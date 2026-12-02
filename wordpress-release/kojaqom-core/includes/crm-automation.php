<?php
/**
 * Daily WP-Cron automation for expiring VIP/Featured slots, downgrading expired owner plans,
 * sending renewal reminders, and dispatching signed CRM webhooks (v2.8.0).
 *
 * @package KojaQomCore
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

define( 'KOJAQOM_CRON_HOOK', 'kojaqom_daily_crm_maintenance' );

/**
 * Schedule daily maintenance cron event.
 */
function kojaqom_crm_schedule_cron(): void {
	if ( ! wp_next_scheduled( KOJAQOM_CRON_HOOK ) ) {
		wp_schedule_event( time() + HOUR_IN_SECONDS, 'daily', KOJAQOM_CRON_HOOK );
	}
}

/**
 * Unschedule cron event on plugin deactivation.
 */
function kojaqom_crm_unschedule_cron(): void {
	$timestamp = wp_next_scheduled( KOJAQOM_CRON_HOOK );
	if ( $timestamp ) {
		wp_unschedule_event( $timestamp, KOJAQOM_CRON_HOOK );
	}
}

/**
 * Daily maintenance routine (uses local WordPress timezone consistently):
 * 1) Automatically deactivate expired VIP & Featured flags on places.
 * 2) End expired ad campaigns.
 * 3) Downgrade expired Business Owner subscriptions (`plan_type -> free`) & notify owners.
 * 4) Send 3-day advance expiry reminder to active paid owners.
 * 5) Dispatch summary webhook if configured.
 */
function kojaqom_run_daily_crm_maintenance(): void {
	global $wpdb;
	$t   = kojaqom_get_tables();
	$now = current_time( 'mysql' );

	// 1. Find expired promoted/featured places using promotion_expires_at.
	$expired_place_ids = $wpdb->get_col(
		$wpdb->prepare(
			"SELECT place_id FROM {$t['place_geo']} WHERE (is_promoted = 1 OR is_featured = 1) AND promotion_expires_at IS NOT NULL AND promotion_expires_at < %s",
			$now
		)
	);

	if ( ! empty( $expired_place_ids ) ) {
		foreach ( $expired_place_ids as $pid ) {
			$pid = (int) $pid;
			update_post_meta( $pid, '_kojaqom_is_promoted', '0' );
			update_post_meta( $pid, '_kojaqom_is_featured', '0' );
			$wpdb->update(
				$t['place_geo'],
				array(
					'is_promoted' => 0,
					'is_featured' => 0,
					'updated_at'  => $now,
				),
				array( 'place_id' => $pid ),
				array( '%d', '%d', '%s' ),
				array( '%d' )
			);
		}
	}

	// 2. End expired ad campaigns.
	$wpdb->query(
		$wpdb->prepare(
			"UPDATE {$t['campaigns']} SET status = 'ended' WHERE status = 'active' AND end_date < %s",
			$now
		)
	);

	// 2b. Expire active timed offers/coupons past their expiry date.
	$wpdb->query(
		$wpdb->prepare(
			"UPDATE {$t['offers']} SET status = 'expired', updated_at = %s WHERE status = 'active' AND expires_at < %s",
			$now,
			$now
		)
	);

	// 3. Downgrade expired Business Owner plans back to `free`.
	$expired_owners = $wpdb->get_results(
		$wpdb->prepare(
			"SELECT * FROM {$t['owners']} WHERE plan_type IN ('featured','vip') AND plan_expires_at IS NOT NULL AND plan_expires_at < %s",
			$now
		)
	);

	foreach ( (array) $expired_owners as $owner ) {
		$wpdb->update(
			$t['owners'],
			array(
				'plan_type'       => 'free',
				'plan_expires_at' => null,
				'updated_at'      => $now,
			),
			array( 'id' => (int) $owner->id ),
			array( '%s', '%s', '%s' ),
			array( '%d' )
		);

		if ( function_exists( 'kojaqom_send_notification' ) && ( ! empty( $owner->email ) || ! empty( $owner->phone ) ) ) {
			$portal_url = kojaqom_get_page_url( 'business_portal', 'business-portal' );
			$plan_lbl   = strtoupper( (string) $owner->plan_type );
			kojaqom_send_notification(
				'plan.expired',
				(string) ( $owner->email ?? '' ),
				'پایان اعتبار پکیج تبلیغاتی کجاقم',
				sprintf( "سلام %s عزیز،\n\nمهلت پکیج %s کسب‌وکار شما در کجاقم به پایان رسید و حساب شما به پکیج پایه تغییر یافت.\nبرای تمدید آنلاین به پرتال کسب‌وکار مراجعه کنید:\n%s", $owner->name, $plan_lbl, $portal_url ),
				array(
					'owner_id' => (int) $owner->id,
					'phone'    => (string) ( $owner->phone ?? '' ),
					'sms_text' => sprintf( 'کجاقم: مهلت پکیج %s شما به پایان رسید. برای تمدید آنلاین به پرتال اصناف مراجعه کنید.', $plan_lbl ),
					'tokens'   => array( $plan_lbl ),
				)
			);
		}
	}

	// 4. Send 3-day advance expiry reminder (once per expiry cycle).
	$soon = wp_date( 'Y-m-d H:i:s', time() + 3 * DAY_IN_SECONDS );
	$expiring_owners = $wpdb->get_results(
		$wpdb->prepare(
			"SELECT * FROM {$t['owners']} WHERE plan_type IN ('featured','vip') AND plan_expires_at IS NOT NULL AND plan_expires_at >= %s AND plan_expires_at <= %s",
			$now,
			$soon
		)
	);

	foreach ( (array) $expiring_owners as $owner ) {
		$rem_key = 'kq_exp_rem_' . (int) $owner->id . '_' . substr( (string) $owner->plan_expires_at, 0, 10 );
		if ( get_transient( $rem_key ) ) {
			continue;
		}
		set_transient( $rem_key, 1, 5 * DAY_IN_SECONDS );
		if ( function_exists( 'kojaqom_send_notification' ) && ( ! empty( $owner->email ) || ! empty( $owner->phone ) ) ) {
			$portal_url = kojaqom_get_page_url( 'business_portal', 'business-portal' );
			$exp_jdate  = function_exists( 'kojaqom_jdate' ) ? kojaqom_jdate( (string) $owner->plan_expires_at ) : substr( (string) $owner->plan_expires_at, 0, 10 );
			$plan_lbl   = strtoupper( (string) $owner->plan_type );
			kojaqom_send_notification(
				'plan.expiring_soon',
				(string) ( $owner->email ?? '' ),
				'یادآوری تمدید پکیج ' . $plan_lbl . ' کجاقم',
				sprintf( "سلام %s عزیز،\n\nاعتبار پکیج %s شما در تاریخ %s به پایان می‌رسد.\nبرای حفظ جایگاه ویژه و پین طلایی نقشه از طریق پرتال اقدام به تمدید نمایید:\n%s", $owner->name, $plan_lbl, $exp_jdate, $portal_url ),
				array(
					'owner_id' => (int) $owner->id,
					'phone'    => (string) ( $owner->phone ?? '' ),
					'sms_text' => sprintf( 'کجاقم: اعتبار پکیج %s شما در تاریخ %s پایان می‌یابد. جهت حفظ جایگاه ویژه از پرتال تمدید کنید.', $plan_lbl, $exp_jdate ),
					'tokens'   => array( $plan_lbl, $exp_jdate ),
				)
			);
		}
	}

	// 5. Auto-expire stale pending payments older than 48 hours & prune logs older than 90 days.
	$stale_pay_cutoff = wp_date( 'Y-m-d H:i:s', time() - 2 * DAY_IN_SECONDS );
	$wpdb->query(
		$wpdb->prepare(
			"UPDATE {$t['payments']} SET status = 'expired' WHERE status = 'pending' AND created_at < %s",
			$stale_pay_cutoff
		)
	);

	$log_cutoff = wp_date( 'Y-m-d H:i:s', time() - 90 * DAY_IN_SECONDS );
	$wpdb->query(
		$wpdb->prepare(
			"DELETE FROM {$t['logs']} WHERE created_at < %s",
			$log_cutoff
		)
	);

	// 5b. Prune expired KojaQom rate-limit, dedup, OTP & login-lockout transients from wp_options (keeps cPanel DB lean).
	if ( ! empty( $wpdb->options ) ) {
		$now_ts = time();
		$wpdb->query(
			$wpdb->prepare(
				"DELETE a, b FROM {$wpdb->options} a
				 INNER JOIN {$wpdb->options} b ON b.option_name = REPLACE(a.option_name, '_transient_timeout_', '_transient_')
				 WHERE (a.option_name LIKE '_transient_timeout_kq_rl_%%'
				    OR a.option_name LIKE '_transient_timeout_kq_trk_%%'
				    OR a.option_name LIKE '_transient_timeout_kq_offcp_%%'
				    OR a.option_name LIKE '_transient_timeout_kq_lfail_%%'
				    OR a.option_name LIKE '_transient_timeout_kq_otp_%%'
				    OR a.option_name LIKE '_transient_timeout_kq_mobv_%%'
				    OR a.option_name LIKE '_transient_timeout_kq_jwt_rev_%%'
				    OR a.option_name LIKE '_transient_timeout_kq_chk_lock_%%'
				    OR a.option_name LIKE '_transient_timeout_kq_idem_%%')
				   AND CAST(a.option_value AS UNSIGNED) < %d",
				$now_ts
			)
		);
	}

	// 6. Notify external CRM if configured.
	if ( ! empty( $expired_place_ids ) || ! empty( $expired_owners ) ) {
		kojaqom_crm_dispatch_webhook(
			'promotions.expired',
			array(
				'expired_places_count' => count( (array) $expired_place_ids ),
				'expired_owners_count' => count( (array) $expired_owners ),
				'place_ids'            => array_map( 'intval', (array) $expired_place_ids ),
			)
		);
	}
}
add_action( KOJAQOM_CRON_HOOK, 'kojaqom_run_daily_crm_maintenance' );

/**
 * Dispatch an outbound HTTPS webhook safely using wp_safe_remote_post (SSRF-hardened).
 *
 * @param string               $event   Event name.
 * @param array<string, mixed> $payload Payload data.
 */
function kojaqom_crm_dispatch_webhook( string $event, array $payload ): void {
	$settings = kojaqom_get_site_settings();
	$url      = trim( (string) ( $settings['crm_webhook_url'] ?? '' ) );

	if ( '' === $url ) {
		return;
	}

	$parsed = wp_parse_url( $url );
	if ( empty( $parsed['scheme'] ) || 'https' !== strtolower( $parsed['scheme'] ) || ! wp_http_validate_url( $url ) ) {
		return;
	}

	$body = wp_json_encode(
		array(
			'event'     => $event,
			'site'      => home_url( '/' ),
			'timestamp' => gmdate( 'c' ),
			'data'      => $payload,
		)
	);

	$raw_secret = ( defined( 'KOJAQOM_WEBHOOK_SECRET' ) && '' !== trim( (string) KOJAQOM_WEBHOOK_SECRET ) )
		? trim( (string) KOJAQOM_WEBHOOK_SECRET )
		: ( function_exists( 'kojaqom_decrypt_secret' )
			? kojaqom_decrypt_secret( (string) ( $settings['crm_webhook_secret'] ?? '' ) )
			: trim( (string) ( $settings['crm_webhook_secret'] ?? '' ) ) );
	$signing_key = '' !== $raw_secret ? $raw_secret : wp_salt( 'auth' );
	$signature   = 'sha256=' . hash_hmac( 'sha256', (string) $body, $signing_key );

	wp_safe_remote_post(
		$url,
		array(
			'timeout'  => 5,
			'blocking' => false,
			'headers'  => array(
				'Content-Type'        => 'application/json; charset=utf-8',
				'X-KojaQom-Event'     => $event,
				'X-KojaQom-Signature' => $signature,
			),
			'body'     => $body,
		)
	);
}
