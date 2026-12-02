<?php
/**
 * Production Payment Gateways (ZarinPal API v4 + Zibal API v1 + Persistent Payments Ledger).
 *
 * - Supports both ZarinPal (payment.zarinpal.com / sandbox.zarinpal.com) and Zibal (gateway.zibal.ir).
 * - Persists every transaction in `wp_kojaqom_payments` with UNIQUE `authority`, `ref_id`, and `card_pan`.
 * - Enforces immutable terminal states & atomic `pending -> paid` transitions to block replay/double-credit.
 * - Uses WordPress local timezone (`wp_date`) consistently and preserves remaining active VIP days on early renewal.
 *
 * @package KojaQomCore
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Resolve configured ZarinPal Merchant ID safely.
 */
function kojaqom_get_zarinpal_merchant_id(): string {
	if ( defined( 'KOJAQOM_ZARINPAL_MERCHANT_ID' ) && '' !== trim( (string) KOJAQOM_ZARINPAL_MERCHANT_ID ) ) {
		return trim( (string) KOJAQOM_ZARINPAL_MERCHANT_ID );
	}
	$settings = kojaqom_get_site_settings();
	$raw      = trim( (string) ( $settings['zarinpal_merchant_id'] ?? '' ) );
	return function_exists( 'kojaqom_decrypt_secret' ) ? kojaqom_decrypt_secret( $raw ) : $raw;
}

/**
 * Resolve configured Zibal Merchant ID safely (supports official `zibal` test merchant in sandbox mode).
 */
function kojaqom_get_zibal_merchant(): string {
	if ( defined( 'KOJAQOM_ZIBAL_MERCHANT' ) && '' !== trim( (string) KOJAQOM_ZIBAL_MERCHANT ) ) {
		return trim( (string) KOJAQOM_ZIBAL_MERCHANT );
	}
	$settings = kojaqom_get_site_settings();
	$raw      = trim( (string) ( $settings['zibal_merchant'] ?? '' ) );
	$merchant = function_exists( 'kojaqom_decrypt_secret' ) ? kojaqom_decrypt_secret( $raw ) : $raw;
	if ( '' === $merchant && ! empty( $settings['zibal_sandbox'] ) ) {
		return 'zibal';
	}
	return $merchant;
}

/**
 * Return list of active & configured payment gateways for the Business Portal checkout UI.
 *
 * @return array<string, string>
 */
function kojaqom_get_available_payment_gateways(): array {
	$settings = kojaqom_get_site_settings();
	$gateways = array();

	if ( ! empty( $settings['zarinpal_enabled'] ) && '' !== kojaqom_get_zarinpal_merchant_id() ) {
		$gateways['zarinpal'] = ! empty( $settings['zarinpal_sandbox'] ) ? 'درگاه زرین‌پال (آزمایشی)' : 'درگاه زرین‌پال';
	}

	if ( ! empty( $settings['zibal_enabled'] ) && '' !== kojaqom_get_zibal_merchant() ) {
		$gateways['zibal'] = ! empty( $settings['zibal_sandbox'] ) ? 'درگاه زیبال (آزمایشی)' : 'درگاه زیبال';
	}

	return $gateways;
}

/**
 * Compute HMAC-SHA256 callback signature bound to transaction parameters & random token.
 * Prevents unauthenticated third parties from cancelling or tampering with pending transactions.
 */
function kojaqom_sign_payment_callback( int $owner_id, int $place_id, string $plan_type, int $amount_toman, string $token ): string {
	$salt    = function_exists( 'wp_salt' ) ? (string) wp_salt( 'auth' ) : ( defined( 'AUTH_KEY' ) ? (string) AUTH_KEY : 'kojaqom-fallback-key' );
	$payload = implode( '|', array( $owner_id, $place_id, sanitize_key( $plan_type ), $amount_toman, $token ) );
	return hash_hmac( 'sha256', $payload, 'kojaqom_pay_cb_v1|' . $salt );
}

/**
 * Generate a URL-safe random callback nonce token.
 */
function kojaqom_generate_payment_cb_token(): string {
	if ( function_exists( 'random_bytes' ) ) {
		try {
			return bin2hex( random_bytes( 10 ) );
		} catch ( Exception $e ) {
			// Fall through to wp_generate_password.
		}
	}
	return function_exists( 'wp_generate_password' ) ? wp_generate_password( 20, false, false ) : md5( uniqid( 'kq_', true ) );
}

/**
 * Verify that initiating a plan payment will not cause a duplicate active plan purchase,
 * accidental downgrade (buying Featured while VIP is active), or concurrent double-checkout.
 *
 * @param int    $owner_id            Owner ID.
 * @param int    $place_id            Target place ID.
 * @param string $plan_type           Requested plan ('featured' or 'vip').
 * @param bool   $allow_early_renewal Allow renewal within 7 days of expiry (never duplicates same-day paid plans).
 * @return array{ok:bool, code?:string, error?:string}
 */
function kojaqom_check_duplicate_plan_purchase( int $owner_id, int $place_id, string $plan_type, bool $allow_early_renewal = false ): array {
	$plan_type = sanitize_key( $plan_type );
	if ( ! in_array( $plan_type, array( 'featured', 'vip' ), true ) ) {
		return array( 'ok' => false, 'code' => 'invalid_plan', 'error' => 'پکیج انتخابی نامعتبر است.' );
	}

	$today_str = function_exists( 'current_time' ) ? current_time( 'Y-m-d' ) : gmdate( 'Y-m-d' );
	$promo_exp = trim( (string) get_post_meta( $place_id, '_kojaqom_promotion_expires_at', true ) );
	$is_vip    = '1' === (string) get_post_meta( $place_id, '_kojaqom_is_promoted', true );
	$is_feat   = '1' === (string) get_post_meta( $place_id, '_kojaqom_is_featured', true );

	if ( '' !== $promo_exp && $promo_exp >= $today_str ) {
		$exp_ts    = strtotime( $promo_exp . ' 23:59:59' );
		$now_ts    = strtotime( $today_str . ' 00:00:00' );
		$days_left = ( false !== $exp_ts && false !== $now_ts ) ? (int) floor( ( $exp_ts - $now_ts ) / DAY_IN_SECONDS ) : 0;
		$exp_fa    = function_exists( 'kojaqom_jdate' ) ? kojaqom_jdate( $promo_exp, false, true ) : $promo_exp;

		// Prevent accidental purchase of Featured while VIP is still active on this place.
		if ( $is_vip && 'featured' === $plan_type ) {
			return array(
				'ok'    => false,
				'code'  => 'active_higher_plan',
				'error' => sprintf( 'پکیج VIP این کسب‌وکار هم‌اکنون تا تاریخ %s فعال است و نیازی به خرید پکیج برگزیده نیست.', $exp_fa ),
			);
		}

		// Prevent accidental duplicate purchase of the exact same active plan when > 7 days remain.
		$same_active = ( 'vip' === $plan_type && $is_vip ) || ( 'featured' === $plan_type && $is_feat && ! $is_vip );
		if ( $same_active && $days_left > 7 && ! $allow_early_renewal ) {
			return array(
				'ok'    => false,
				'code'  => 'plan_already_active',
				'error' => sprintf( 'این پکیج هم‌اکنون تا تاریخ %s (بیش از %d روز باقی‌مانده) برای این کسب‌وکار فعال است. برای جلوگیری از پرداخت تکراری، تمدید از ۷ روز مانده به انقضا امکان‌پذیر است.', $exp_fa, $days_left ),
			);
		}
	}

	global $wpdb;
	if ( isset( $wpdb ) && is_object( $wpdb ) && function_exists( 'kojaqom_get_tables' ) ) {
		$t             = kojaqom_get_tables();
		$now_ts        = time();
		$recent_paid   = gmdate( 'Y-m-d H:i:s', $now_ts - 10 * MINUTE_IN_SECONDS );
		$recent_pend   = gmdate( 'Y-m-d H:i:s', $now_ts - 90 );
		$now_local_ts  = function_exists( 'current_time' ) ? (int) current_time( 'timestamp' ) : $now_ts;
		if ( $now_local_ts > 0 ) {
			$recent_paid = gmdate( 'Y-m-d H:i:s', $now_local_ts - 10 * MINUTE_IN_SECONDS );
			$recent_pend = gmdate( 'Y-m-d H:i:s', $now_local_ts - 90 );
		}

		$dup_paid = $wpdb->get_var(
			$wpdb->prepare(
				"SELECT id FROM {$t['payments']} WHERE owner_id = %d AND place_id = %d AND plan_type = %s AND status = 'paid' AND verified_at >= %s LIMIT 1",
				$owner_id,
				$place_id,
				$plan_type,
				$recent_paid
			)
		);
		if ( ! empty( $dup_paid ) ) {
			return array(
				'ok'    => false,
				'code'  => 'recent_paid_duplicate',
				'error' => 'پرداخت مشابهی برای همین پکیج به‌تازگی با موفقیت ثبت شده است. برای جلوگیری از ثبت دوگانه، امکان ایجاد فاکتور تکراری وجود ندارد.',
			);
		}

		$dup_pending = $wpdb->get_var(
			$wpdb->prepare(
				"SELECT id FROM {$t['payments']} WHERE owner_id = %d AND place_id = %d AND plan_type = %s AND status = 'pending' AND created_at >= %s LIMIT 1",
				$owner_id,
				$place_id,
				$plan_type,
				$recent_pend
			)
		);
		if ( ! empty( $dup_pending ) ) {
			return array(
				'ok'    => false,
				'code'  => 'pending_checkout_exists',
				'error' => 'درخواست پرداخت مشابهی در ۹۰ ثانیه گذشته ایجاد شده است. لطفاً صفحه درگاه قبلی را تکمیل کنید یا پس از دو دقیقه مجدداً تلاش کنید.',
			);
		}
	}

	return array( 'ok' => true );
}

/**
 * Initiate a plan payment via ZarinPal v4 or Zibal v1 and log a pending row in `kojaqom_payments`.
 *
 * @param int    $owner_id  KojaQom owner ID.
 * @param int    $place_id  Target place ID.
 * @param string $plan_type 'featured' or 'vip'.
 * @param string $gateway   Optional preferred gateway ('zarinpal' or 'zibal').
 * @return array{ok:bool, payment_url?:string, authority?:string, gateway?:string, error?:string}
 */
function kojaqom_initiate_plan_payment( int $owner_id, int $place_id, string $plan_type, string $gateway = '' ): array {
	// 0. Prevent duplicate active plan purchase & concurrent double-submit race conditions.
	$dup_check = kojaqom_check_duplicate_plan_purchase( $owner_id, $place_id, $plan_type );
	if ( empty( $dup_check['ok'] ) ) {
		return $dup_check;
	}
	$lock_key = 'kq_chk_lock_' . md5( $owner_id . '|' . $place_id . '|' . sanitize_key( $plan_type ) );
	if ( get_transient( $lock_key ) ) {
		return array(
			'ok'    => false,
			'code'  => 'checkout_in_progress',
			'error' => 'درخواست پرداخت شما هم‌اکنون در حال پردازش است. لطفاً چند ثانیه صبر کنید.',
		);
	}
	set_transient( $lock_key, 1, 15 );

	$settings  = kojaqom_get_site_settings();
	$available = kojaqom_get_available_payment_gateways();

	$requested = sanitize_key( $gateway );
	if ( '' !== $requested && isset( $available[ $requested ] ) ) {
		$chosen = $requested;
	} else {
		$default_gw = sanitize_key( (string) ( $settings['default_payment_gateway'] ?? 'zarinpal' ) );
		if ( isset( $available[ $default_gw ] ) ) {
			$chosen = $default_gw;
		} elseif ( ! empty( $available ) ) {
			$keys   = array_keys( $available );
			$chosen = (string) $keys[0];
		} else {
			delete_transient( $lock_key );
			return array(
				'ok'    => false,
				'error' => 'هیچ درگاه پرداخت فعالی (زرین‌پال یا زیبال) در تنظیمات کجاقم پیکربندی نشده است. لطفاً از طریق تیکت اقدام کنید.',
			);
		}
	}

	$is_online    = function_exists( 'kojaqom_is_online_place' ) && kojaqom_is_online_place( $place_id );
	$amount_toman = function_exists( 'kojaqom_get_place_plan_price' )
		? kojaqom_get_place_plan_price( $place_id, $plan_type )
		: ( 'vip' === $plan_type
			? max( 10000, (int) ( $settings['vip_plan_price'] ?? 2400000 ) )
			: max( 10000, (int) ( $settings['featured_plan_price'] ?? 950000 ) ) );
	$amount_rials = $amount_toman * 10;
	$description  = $is_online
		? sprintf( 'ارتقای پکیج کسب‌وکار آنلاین (%s) در کجاقم (#%d)', strtoupper( $plan_type ), $place_id )
		: sprintf( 'ارتقای پکیج %s در کجاقم (مکان #%d)', strtoupper( $plan_type ), $place_id );
	$portal_url   = kojaqom_get_page_url( 'business_portal', 'business-portal' );
	$cb_tok       = kojaqom_generate_payment_cb_token();
	$cb_sig       = kojaqom_sign_payment_callback( $owner_id, $place_id, $plan_type, $amount_toman, $cb_tok );

	global $wpdb;
	$t = kojaqom_get_tables();

	// 1. Zibal Payment Gateway (API v1).
	if ( 'zibal' === $chosen ) {
		$sandbox  = ! empty( $settings['zibal_sandbox'] );
		$merchant = $sandbox ? 'zibal' : kojaqom_get_zibal_merchant();
		if ( '' === $merchant ) {
			delete_transient( $lock_key );
			return array( 'ok' => false, 'error' => 'کد مرچنت درگاه زیبال تنظیم نشده است.' );
		}

		$callback = add_query_arg(
			array(
				'kojaqom_payment_cb' => '1',
				'kq_gw'              => 'zibal',
				'kq_tok'             => $cb_tok,
				'kq_sig'             => $cb_sig,
			),
			$portal_url
		);

		$response = wp_safe_remote_post(
			'https://gateway.zibal.ir/v1/request',
			array(
				'timeout' => 15,
				'headers' => array(
					'Content-Type' => 'application/json',
					'Accept'       => 'application/json',
				),
				'body'    => wp_json_encode(
					array(
						'merchant'    => $merchant,
						'amount'      => $amount_rials,
						'callbackUrl' => $callback,
						'description' => $description,
						'orderId'     => sprintf( 'KQ-%d-%d-%d', $owner_id, $place_id, time() ),
					)
				),
			)
		);

		if ( is_wp_error( $response ) ) {
			delete_transient( $lock_key );
			return array( 'ok' => false, 'error' => 'خطا در اتصال به درگاه پرداخت زیبال.' );
		}

		$body     = json_decode( (string) wp_remote_retrieve_body( $response ), true );
		$result   = (int) ( $body['result'] ?? 0 );
		$track_id = isset( $body['trackId'] ) ? preg_replace( '/[^0-9]/', '', (string) $body['trackId'] ) : '';

		if ( 100 !== $result || '' === $track_id ) {
			delete_transient( $lock_key );
			return array( 'ok' => false, 'error' => 'پاسخ نامعتبر از درگاه زیبال دریافت شد.' );
		}

		$authority = 'zibal_' . $track_id;
		$inserted  = $wpdb->insert(
			$t['payments'],
			array(
				'owner_id'     => $owner_id,
				'place_id'     => $place_id,
				'plan_type'    => $plan_type,
				'amount_toman' => $amount_toman,
				'gateway'      => $sandbox ? 'zibal_sandbox' : 'zibal',
				'authority'    => $authority,
				'status'       => 'pending',
				'created_at'   => current_time( 'mysql' ),
			),
			array( '%d', '%d', '%s', '%d', '%s', '%s', '%s', '%s' )
		);

		if ( ! $inserted ) {
			delete_transient( $lock_key );
			return array( 'ok' => false, 'error' => 'خطا در ثبت اولیه تراکنش در پایگاه داده. لطفاً مجدداً تلاش کنید.' );
		}

		return array(
			'ok'          => true,
			'gateway'     => 'zibal',
			'authority'   => $authority,
			'payment_url' => 'https://gateway.zibal.ir/start/' . rawurlencode( $track_id ),
		);
	}

	// 2. ZarinPal Payment Gateway (API v4).
	$merchant_id = kojaqom_get_zarinpal_merchant_id();
	if ( '' === $merchant_id ) {
		delete_transient( $lock_key );
		return array( 'ok' => false, 'error' => 'کد مرچنت درگاه زرین‌پال تنظیم نشده است.' );
	}

	$sandbox  = ! empty( $settings['zarinpal_sandbox'] );
	$api_base = $sandbox ? 'https://sandbox.zarinpal.com' : 'https://payment.zarinpal.com';
	$callback = add_query_arg(
		array(
			'kojaqom_payment_cb' => '1',
			'kq_gw'              => 'zarinpal',
			'kq_tok'             => $cb_tok,
			'kq_sig'             => $cb_sig,
		),
		$portal_url
	);

	$response = wp_safe_remote_post(
		$api_base . '/pg/v4/payment/request.json',
		array(
			'timeout' => 15,
			'headers' => array(
				'Content-Type' => 'application/json',
				'Accept'       => 'application/json',
			),
			'body'    => wp_json_encode(
				array(
					'merchant_id'  => $merchant_id,
					'amount'       => $amount_rials,
					'callback_url' => $callback,
					'description'  => $description,
				)
			),
		)
	);

	if ( is_wp_error( $response ) ) {
		delete_transient( $lock_key );
		return array( 'ok' => false, 'error' => 'خطا در اتصال به درگاه پرداخت زرین‌پال.' );
	}

	$body = json_decode( (string) wp_remote_retrieve_body( $response ), true );
	if ( ! is_array( $body ) || empty( $body['data']['authority'] ) ) {
		delete_transient( $lock_key );
		return array( 'ok' => false, 'error' => 'پاسخ نامعتبر از درگاه زرین‌پال دریافت شد.' );
	}

	$authority = sanitize_text_field( (string) $body['data']['authority'] );

	$inserted = $wpdb->insert(
		$t['payments'],
		array(
			'owner_id'     => $owner_id,
			'place_id'     => $place_id,
			'plan_type'    => $plan_type,
			'amount_toman' => $amount_toman,
			'gateway'      => $sandbox ? 'zarinpal_sandbox' : 'zarinpal',
			'authority'    => $authority,
			'status'       => 'pending',
			'created_at'   => current_time( 'mysql' ),
		),
		array( '%d', '%d', '%s', '%d', '%s', '%s', '%s', '%s' )
	);

	if ( ! $inserted ) {
		delete_transient( $lock_key );
		return array( 'ok' => false, 'error' => 'خطا در ثبت اولیه تراکنش در پایگاه داده. لطفاً مجدداً تلاش کنید.' );
	}

	return array(
		'ok'          => true,
		'gateway'     => 'zarinpal',
		'authority'   => $authority,
		'payment_url' => $api_base . '/pg/StartPay/' . rawurlencode( $authority ),
	);
}

/**
 * Atomically finalize a verified payment, upgrade owner plan (preserving remaining days),
 * activate VIP/Featured place meta & campaign, and dispatch email/SMS receipt.
 *
 * @param object               $tx       Row from `wp_kojaqom_payments`.
 * @param string               $ref_id   Bank reference ID.
 * @param string               $card_pan Masked card PAN.
 * @param array<string, mixed> $raw_data Raw verified gateway payload.
 */
function kojaqom_finalize_verified_payment( object $tx, string $ref_id, string $card_pan, array $raw_data = array() ): void {
	global $wpdb;
	$t = kojaqom_get_tables();

	$now_local = current_time( 'mysql' );
	$owner_id  = (int) $tx->owner_id;
	$place_id  = (int) $tx->place_id;
	$plan_type = sanitize_key( (string) $tx->plan_type );

	// Preserve remaining active days when renewing early (using WordPress local timezone consistently).
	$existing_owner = $wpdb->get_row( $wpdb->prepare( "SELECT * FROM {$t['owners']} WHERE id = %d", $owner_id ) );
	$tz             = function_exists( 'wp_timezone' ) ? wp_timezone() : new DateTimeZone( 'Asia/Tehran' );
	$now_dt         = new DateTimeImmutable( 'now', $tz );
	$base_ts        = $now_dt->getTimestamp();
	$has_active_sub = false;
	if ( $existing_owner && ! empty( $existing_owner->plan_expires_at ) ) {
		$prev_dt = DateTimeImmutable::createFromFormat( 'Y-m-d H:i:s', (string) $existing_owner->plan_expires_at, $tz );
		if ( false !== $prev_dt && $prev_dt->getTimestamp() > $base_ts ) {
			$base_ts        = $prev_dt->getTimestamp();
			$has_active_sub = true;
		}
	}
	$plan_ent      = function_exists( 'kojaqom_get_place_plan_entitlements' )
		? kojaqom_get_place_plan_entitlements( $place_id, $plan_type )
		: array( 'duration_days' => 30 );
	$duration_days = max( 1, min( 365, (int) ( $plan_ent['duration_days'] ?? 30 ) ) );
	$expires       = wp_date( 'Y-m-d H:i:s', $base_ts + $duration_days * DAY_IN_SECONDS );

	// Never downgrade an active VIP owner to Featured during overlapping renewals.
	$plan_rank      = array(
		'free'     => 0,
		'featured' => 1,
		'vip'      => 2,
	);
	$effective_plan = $plan_type;
	if ( $has_active_sub && $existing_owner ) {
		$cur_plan = sanitize_key( (string) $existing_owner->plan_type );
		if ( ( $plan_rank[ $cur_plan ] ?? 0 ) > ( $plan_rank[ $plan_type ] ?? 0 ) ) {
			$effective_plan = $cur_plan;
		}
	}

	// Atomic transition strictly from pending -> paid to prevent race conditions.
	$updated = $wpdb->query(
		$wpdb->prepare(
			"UPDATE {$t['payments']} SET status = 'paid', ref_id = %s, card_pan = %s, verified_at = %s WHERE id = %d AND status = 'pending'",
			$ref_id,
			$card_pan,
			$now_local,
			(int) $tx->id
		)
	);

	if ( ! $updated ) {
		return;
	}

	$wpdb->update(
		$t['owners'],
		array(
			'plan_type'       => $effective_plan,
			'plan_expires_at' => $expires,
			'updated_at'      => $now_local,
		),
		array( 'id' => $owner_id ),
		array( '%s', '%s', '%s' ),
		array( '%d' )
	);

	if ( $place_id > 0 ) {
		update_post_meta( $place_id, '_kojaqom_is_featured', '1' );
		if ( 'vip' === $effective_plan || 'vip' === $plan_type ) {
			update_post_meta( $place_id, '_kojaqom_is_promoted', '1' );
		}
		update_post_meta( $place_id, '_kojaqom_promotion_expires_at', substr( $expires, 0, 10 ) );
		kojaqom_sync_place_geo_row( $place_id );

		$is_online_place = function_exists( 'kojaqom_is_online_place' ) && kojaqom_is_online_place( $place_id );
		$camp_slot       = $is_online_place
			? ( 'vip' === $plan_type ? 'online_vip' : 'online_featured' )
			: ( 'vip' === $plan_type ? 'map_pin_vip' : 'homepage_featured' );
		$camp_prefix     = $is_online_place ? 'پکیج کسب‌وکار آنلاین ' : 'پکیج آنلاین ';

		$wpdb->insert(
			$t['campaigns'],
			array(
				'title'        => $camp_prefix . strtoupper( $plan_type ) . ( $ref_id ? ' #' . $ref_id : '' ),
				'owner_id'     => $owner_id,
				'place_id'     => $place_id,
				'slot_type'    => $camp_slot,
				'status'       => 'active',
				'start_date'   => $now_local,
				'end_date'     => $expires,
				'budget_toman' => (int) $tx->amount_toman,
				'created_at'   => $now_local,
			),
			array( '%s', '%d', '%d', '%s', '%s', '%s', '%s', '%d', '%s' )
		);
	}

	$owner = $wpdb->get_row( $wpdb->prepare( "SELECT * FROM {$t['owners']} WHERE id = %d", $owner_id ) );
	if ( function_exists( 'kojaqom_notify_payment_verified' ) ) {
		kojaqom_notify_payment_verified( $owner ?: null, $place_id, $plan_type, (int) $tx->amount_toman, $ref_id );
	}

	do_action( 'kojaqom_plan_payment_verified', $owner_id, $place_id, $plan_type, $raw_data );
}

/**
 * Handle ZarinPal & Zibal callback verification when returning to the Business Portal.
 */
add_action(
	'template_redirect',
	static function (): void {
		if ( empty( $_GET['kojaqom_payment_cb'] ) ) {
			return;
		}

		$gw_hint  = isset( $_GET['kq_gw'] ) ? sanitize_key( wp_unslash( $_GET['kq_gw'] ) ) : '';
		$is_zibal = ( 'zibal' === $gw_hint ) || ( ! empty( $_GET['trackId'] ) && empty( $_GET['Authority'] ) );

		if ( $is_zibal ) {
			if ( empty( $_GET['trackId'] ) ) {
				return;
			}
			$track_id  = preg_replace( '/[^0-9]/', '', sanitize_text_field( wp_unslash( $_GET['trackId'] ) ) );
			$authority = 'zibal_' . $track_id;
		} else {
			if ( empty( $_GET['Authority'] ) ) {
				return;
			}
			$track_id  = '';
			$authority = sanitize_text_field( wp_unslash( $_GET['Authority'] ) );
		}

		global $wpdb;
		$t          = kojaqom_get_tables();
		$portal_url = kojaqom_get_page_url( 'business_portal', 'business-portal' );

		$tx = $wpdb->get_row( $wpdb->prepare( "SELECT * FROM {$t['payments']} WHERE authority = %s LIMIT 1", $authority ) );
		if ( ! $tx ) {
			wp_safe_redirect( add_query_arg( array( 'kq_paid' => '0' ), $portal_url ) );
			exit;
		}

		// Idempotency guard: already verified transaction redirects cleanly.
		if ( 'paid' === $tx->status ) {
			wp_safe_redirect(
				add_query_arg(
					array(
						'kq_paid' => '1',
						'plan'    => $tx->plan_type,
						'kq_ref'  => $tx->ref_id,
					),
					$portal_url
				)
			);
			exit;
		}

		// Terminal states (`cancelled`, `failed`, `expired`) are immutable.
		if ( 'pending' !== $tx->status ) {
			wp_safe_redirect( add_query_arg( array( 'kq_paid' => '0' ), $portal_url ) );
			exit;
		}

		// Cryptographic callback signature check: blocks unauthenticated cancellation/tampering of pending transactions.
		$cb_tok = isset( $_GET['kq_tok'] ) ? sanitize_text_field( wp_unslash( $_GET['kq_tok'] ) ) : '';
		$cb_sig = isset( $_GET['kq_sig'] ) ? sanitize_text_field( wp_unslash( $_GET['kq_sig'] ) ) : '';
		$exp_sig = '' !== $cb_tok
			? kojaqom_sign_payment_callback( (int) $tx->owner_id, (int) $tx->place_id, (string) $tx->plan_type, (int) $tx->amount_toman, $cb_tok )
			: '';
		if ( '' === $cb_tok || '' === $cb_sig || ! hash_equals( $exp_sig, $cb_sig ) ) {
			if ( function_exists( 'kojaqom_log_system_event' ) ) {
				kojaqom_log_system_event(
					array(
						'log_type'  => 'audit',
						'event_key' => 'payment.callback_rejected',
						'provider'  => (string) $tx->gateway,
						'status'    => 'failed',
						'ref_id'    => (string) $tx->authority,
						'summary'   => 'رد درخواست بازگشت درگاه با امضای نامعتبر بدون تغییر وضعیت تراکنش.',
					)
				);
			}
			wp_safe_redirect( add_query_arg( array( 'kq_paid' => '0' ), $portal_url ) );
			exit;
		}

		// Branch A: Zibal verification.
		if ( in_array( (string) $tx->gateway, array( 'zibal', 'zibal_sandbox' ), true ) ) {
			$success = sanitize_text_field( wp_unslash( $_GET['success'] ?? '0' ) );
			if ( '1' !== $success ) {
				$wpdb->update(
					$t['payments'],
					array( 'status' => 'cancelled' ),
					array( 'id' => (int) $tx->id, 'status' => 'pending' ),
					array( '%s' ),
					array( '%d', '%s' )
				);
				wp_safe_redirect( add_query_arg( array( 'kq_paid' => '0' ), $portal_url ) );
				exit;
			}

			$sandbox  = ( 'zibal_sandbox' === (string) $tx->gateway );
			$merchant = $sandbox ? 'zibal' : kojaqom_get_zibal_merchant();

			$verify = wp_safe_remote_post(
				'https://gateway.zibal.ir/v1/verify',
				array(
					'timeout' => 15,
					'headers' => array(
						'Content-Type' => 'application/json',
						'Accept'       => 'application/json',
					),
					'body'    => wp_json_encode(
						array(
							'merchant' => $merchant,
							'trackId'  => (int) $track_id,
						)
					),
				)
			);

			if ( is_wp_error( $verify ) ) {
				$wpdb->update( $t['payments'], array( 'status' => 'failed' ), array( 'id' => (int) $tx->id, 'status' => 'pending' ), array( '%s' ), array( '%d', '%s' ) );
				wp_safe_redirect( add_query_arg( array( 'kq_paid' => '0' ), $portal_url ) );
				exit;
			}

			$body           = json_decode( (string) wp_remote_retrieve_body( $verify ), true );
			$result         = (int) ( $body['result'] ?? 0 );
			$verified_rials = isset( $body['amount'] ) ? (int) $body['amount'] : 0;
			$expected_rials = (int) $tx->amount_toman * 10;

			if ( in_array( $result, array( 100, 201 ), true ) && $expected_rials > 0 && $verified_rials === $expected_rials ) {
				$ref_id   = sanitize_text_field( (string) ( $body['refNumber'] ?? $track_id ) );
				$card_pan = sanitize_text_field( (string) ( $body['cardNumber'] ?? '' ) );
				kojaqom_finalize_verified_payment( $tx, $ref_id, $card_pan, is_array( $body ) ? $body : array() );

				wp_safe_redirect(
					add_query_arg(
						array(
							'kq_paid' => '1',
							'plan'    => $tx->plan_type,
							'kq_ref'  => $ref_id,
						),
						$portal_url
					)
				);
				exit;
			}

			$wpdb->update( $t['payments'], array( 'status' => 'failed' ), array( 'id' => (int) $tx->id, 'status' => 'pending' ), array( '%s' ), array( '%d', '%s' ) );
			wp_safe_redirect( add_query_arg( array( 'kq_paid' => '0' ), $portal_url ) );
			exit;
		}

		// Branch B: ZarinPal v4 verification.
		$status = sanitize_text_field( wp_unslash( $_GET['Status'] ?? '' ) );
		if ( 'OK' !== $status ) {
			$wpdb->update(
				$t['payments'],
				array( 'status' => 'cancelled' ),
				array( 'id' => (int) $tx->id, 'status' => 'pending' ),
				array( '%s' ),
				array( '%d', '%s' )
			);
			wp_safe_redirect( add_query_arg( array( 'kq_paid' => '0' ), $portal_url ) );
			exit;
		}

		$merchant_id = kojaqom_get_zarinpal_merchant_id();
		$sandbox     = ( 'zarinpal_sandbox' === (string) $tx->gateway );
		$api_base    = $sandbox ? 'https://sandbox.zarinpal.com' : 'https://payment.zarinpal.com';

		$verify = wp_safe_remote_post(
			$api_base . '/pg/v4/payment/verify.json',
			array(
				'timeout' => 15,
				'headers' => array(
					'Content-Type' => 'application/json',
					'Accept'       => 'application/json',
				),
				'body'    => wp_json_encode(
					array(
						'merchant_id' => $merchant_id,
						'amount'      => (int) $tx->amount_toman * 10,
						'authority'   => $authority,
					)
				),
			)
		);

		if ( is_wp_error( $verify ) ) {
			$wpdb->update( $t['payments'], array( 'status' => 'failed' ), array( 'id' => (int) $tx->id, 'status' => 'pending' ), array( '%s' ), array( '%d', '%s' ) );
			wp_safe_redirect( add_query_arg( array( 'kq_paid' => '0' ), $portal_url ) );
			exit;
		}

		$body = json_decode( (string) wp_remote_retrieve_body( $verify ), true );
		$code = (int) ( $body['data']['code'] ?? 0 );

		if ( in_array( $code, array( 100, 101 ), true ) ) {
			$ref_id   = sanitize_text_field( (string) ( $body['data']['ref_id'] ?? '' ) );
			$card_pan = sanitize_text_field( (string) ( $body['data']['card_pan'] ?? '' ) );
			kojaqom_finalize_verified_payment( $tx, $ref_id, $card_pan, is_array( $body['data'] ?? null ) ? $body['data'] : array() );

			wp_safe_redirect(
				add_query_arg(
					array(
						'kq_paid' => '1',
						'plan'    => $tx->plan_type,
						'kq_ref'  => $ref_id,
					),
					$portal_url
				)
			);
			exit;
		}

		$wpdb->update( $t['payments'], array( 'status' => 'failed' ), array( 'id' => (int) $tx->id, 'status' => 'pending' ), array( '%s' ), array( '%d', '%s' ) );
		wp_safe_redirect( add_query_arg( array( 'kq_paid' => '0' ), $portal_url ) );
		exit;
	}
);
