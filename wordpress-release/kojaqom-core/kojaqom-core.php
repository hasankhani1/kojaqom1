<?php
/**
 * Plugin Name:       KojaQom Core | هسته و CRM کجاقم
 * Plugin URI:        https://kojaqom.ir
 * Description:       افزونه جامع هسته، پایگاه‌داده اختصاصی (۱۳ جدول SQL)، انواع پست سفارشی، نقشه هوشمند و آفلاین استان قم، پرتال صاحبان کسب‌وکار، تخفیف‌های زمان‌دار، تیک آبی/طلایی، درگاه پرداخت (زرین‌پال/زیبال)، سامانه پیامکی (ملی‌پیامک/کاوه‌نگار)، سطوح دسترسی و CRM یکپارچه پلتفرم گردشگری و کشف شهر قم (کجاقم).
 * Version:           2.8.0
 * Requires at least: 6.4
 * Requires PHP:      8.1
 * Author:            KojaQom Engineering Team
 * License:           GPL-2.0-or-later
 * License URI:       https://www.gnu.org/licenses/gpl-2.0.html
 * Text Domain:       kojaqom-core
 * Domain Path:       /languages
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

define( 'KOJAQOM_CORE_VERSION', '2.8.0' );
define( 'KOJAQOM_CORE_DB_VERSION', '2.8.0' );
define( 'KOJAQOM_CORE_FILE', __FILE__ );
define( 'KOJAQOM_CORE_DIR', plugin_dir_path( __FILE__ ) );
define( 'KOJAQOM_CORE_URL', plugin_dir_url( __FILE__ ) );

// Load modular components.
require_once KOJAQOM_CORE_DIR . 'includes/jalali-date.php';
require_once KOJAQOM_CORE_DIR . 'includes/notifications.php';
require_once KOJAQOM_CORE_DIR . 'includes/db-schema.php';
require_once KOJAQOM_CORE_DIR . 'includes/offline-maps.php';
require_once KOJAQOM_CORE_DIR . 'includes/roles-crm.php';
require_once KOJAQOM_CORE_DIR . 'includes/cpt-and-taxonomies.php';
require_once KOJAQOM_CORE_DIR . 'includes/metaboxes.php';
require_once KOJAQOM_CORE_DIR . 'includes/owner-reviews.php';
require_once KOJAQOM_CORE_DIR . 'includes/payments-hook.php';
require_once KOJAQOM_CORE_DIR . 'includes/pages-cms.php';
require_once KOJAQOM_CORE_DIR . 'includes/jwt-auth.php';
require_once KOJAQOM_CORE_DIR . 'includes/rest-api.php';
require_once KOJAQOM_CORE_DIR . 'includes/crm-automation.php';
require_once KOJAQOM_CORE_DIR . 'includes/seed-demo-data.php';
require_once KOJAQOM_CORE_DIR . 'includes/shortcodes.php';
require_once KOJAQOM_CORE_DIR . 'includes/admin-reports.php';
require_once KOJAQOM_CORE_DIR . 'includes/admin-crm-pages.php';

/**
 * Encrypt a sensitive credential at rest using AES-256-GCM keyed from WordPress auth salt.
 * Transparently returns plaintext if OpenSSL is unavailable.
 */
function kojaqom_encrypt_secret( string $plain ): string {
	$plain = trim( $plain );
	if ( '' === $plain ) {
		return '';
	}
	if ( 0 === strpos( $plain, 'enc:v1:' ) ) {
		return $plain;
	}
	if ( ! function_exists( 'openssl_encrypt' ) || ! function_exists( 'random_bytes' ) ) {
		return $plain;
	}
	$salt = function_exists( 'wp_salt' ) ? (string) wp_salt( 'auth' ) : ( defined( 'AUTH_KEY' ) ? (string) AUTH_KEY : 'kojaqom-fallback-key' );
	$key  = hash( 'sha256', 'kojaqom_secret_v1|' . $salt, true );
	try {
		$iv = random_bytes( 12 );
	} catch ( Exception $e ) {
		return $plain;
	}
	$tag        = '';
	$ciphertext = openssl_encrypt( $plain, 'aes-256-gcm', $key, OPENSSL_RAW_DATA, $iv, $tag );
	if ( false === $ciphertext || '' === $tag ) {
		return $plain;
	}
	return 'enc:v1:' . base64_encode( $iv . $tag . $ciphertext );
}

/**
 * Decrypt a credential stored via `kojaqom_encrypt_secret()`. Backwards-compatible with plaintext values.
 */
function kojaqom_decrypt_secret( string $stored ): string {
	$stored = trim( $stored );
	if ( '' === $stored ) {
		return '';
	}
	if ( 0 !== strpos( $stored, 'enc:v1:' ) ) {
		return $stored;
	}
	if ( ! function_exists( 'openssl_decrypt' ) ) {
		return '';
	}
	$raw = base64_decode( substr( $stored, 7 ), true );
	if ( false === $raw || strlen( $raw ) <= 28 ) {
		return '';
	}
	$iv         = substr( $raw, 0, 12 );
	$tag        = substr( $raw, 12, 16 );
	$ciphertext = substr( $raw, 28 );
	$salt       = function_exists( 'wp_salt' ) ? (string) wp_salt( 'auth' ) : ( defined( 'AUTH_KEY' ) ? (string) AUTH_KEY : 'kojaqom-fallback-key' );
	$key        = hash( 'sha256', 'kojaqom_secret_v1|' . $salt, true );
	$plain      = openssl_decrypt( $ciphertext, 'aes-256-gcm', $key, OPENSSL_RAW_DATA, $iv, $tag );
	return false !== $plain ? $plain : '';
}

/**
 * Record an SMS delivery or Security Audit event into `{prefix}kojaqom_logs`.
 *
 * @param array<string, mixed> $entry Structured log entry.
 */
function kojaqom_log_system_event( array $entry ): void {
	global $wpdb;
	if ( ! isset( $wpdb ) || ! is_object( $wpdb ) || ! function_exists( 'kojaqom_get_tables' ) ) {
		return;
	}
	$t        = kojaqom_get_tables();
	$log_type = in_array( (string) ( $entry['log_type'] ?? 'audit' ), array( 'sms', 'audit' ), true )
		? (string) $entry['log_type']
		: 'audit';
	$status   = in_array( (string) ( $entry['status'] ?? 'info' ), array( 'ok', 'failed', 'info' ), true )
		? (string) $entry['status']
		: 'info';

	$actor_id   = isset( $entry['actor_id'] ) ? absint( $entry['actor_id'] ) : ( function_exists( 'get_current_user_id' ) ? (int) get_current_user_id() : 0 );
	$actor_name = isset( $entry['actor_name'] ) ? (string) $entry['actor_name'] : '';
	if ( '' === $actor_name && $actor_id > 0 && function_exists( 'wp_get_current_user' ) ) {
		$u          = wp_get_current_user();
		$actor_name = $u instanceof WP_User ? (string) $u->display_name : '';
	}

	$wpdb->insert(
		$t['logs'],
		array(
			'log_type'   => $log_type,
			'event_key'  => mb_substr( sanitize_text_field( (string) ( $entry['event_key'] ?? '' ) ), 0, 64 ),
			'provider'   => mb_substr( sanitize_text_field( (string) ( $entry['provider'] ?? '' ) ), 0, 32 ),
			'recipient'  => mb_substr( sanitize_text_field( (string) ( $entry['recipient'] ?? '' ) ), 0, 120 ),
			'status'     => $status,
			'ref_id'     => mb_substr( sanitize_text_field( (string) ( $entry['ref_id'] ?? '' ) ), 0, 80 ),
			'actor_id'   => $actor_id,
			'actor_name' => mb_substr( sanitize_text_field( $actor_name ), 0, 120 ),
			'summary'    => mb_substr( sanitize_text_field( (string) ( $entry['summary'] ?? '' ) ), 0, 255 ),
			'details'    => mb_substr( sanitize_textarea_field( (string) ( $entry['details'] ?? '' ) ), 0, 2000 ),
			'created_at' => function_exists( 'current_time' ) ? current_time( 'mysql' ) : gmdate( 'Y-m-d H:i:s' ),
		),
		array( '%s', '%s', '%s', '%s', '%s', '%s', '%d', '%s', '%s', '%s', '%s' )
	);
}

/**
 * Return default site settings merged with saved options.
 *
 * Note: Visual theme colors & border-radius are managed solely in `kojaqom_pages_content['appearance']`.
 *
 * @return array<string, mixed>
 */
function kojaqom_get_site_settings(): array {
	$defaults = array(
		'site_title'              => 'کجاقم',
		'site_tagline'            => 'پلتفرم جامع گردشگری و کشف شهر قم',
		'site_description'        => 'مرجع هوشمند معرفی مکان‌های دیدنی، رستوران‌ها، کافه‌ها، مراکز خرید، رویدادها و خدمات شهری قم',
		'contact_phone'           => '025-32900100',
		'contact_email'           => 'info@kojaqom.ir',
		'default_city'            => 'قم',
		'enable_submissions'      => 1,
		'copyright_text'          => 'تمامی حقوق برای پلتفرم گردشگری و کشف شهر قم (کجاقم) محفوظ است.',
		'instagram'               => 'kojaqom_ir',
		'telegram'                => 'kojaqom_ir',
		'eitaa'                   => 'kojaqom_ir',
		'bale'                    => 'kojaqom_ir',
		'crm_webhook_url'         => '',
		'crm_webhook_secret'      => '',
		'trusted_proxy_headers'   => 0,
		'default_payment_gateway' => 'zarinpal',
		'zarinpal_enabled'        => 1,
		'zarinpal_merchant_id'    => '',
		'zarinpal_sandbox'        => 1,
		'zibal_enabled'           => 0,
		'zibal_merchant'          => '',
		'zibal_sandbox'           => 1,
		'featured_plan_price'        => 950000,
		'vip_plan_price'             => 2400000,
		'online_featured_plan_price' => 650000,
		'online_vip_plan_price'      => 1650000,
		'sms_provider'            => '',
		'sms_admin_phone'         => '',
		'sms_events_lead'         => 1,
		'sms_events_ticket'       => 1,
		'sms_events_payment'      => 1,
		'sms_events_expiry'       => 1,
		'kavenegar_api_key'           => '',
		'kavenegar_sender'            => '',
		'kavenegar_template'          => '',
		'kavenegar_template_otp'      => '',
		'kavenegar_template_payment'  => '',
		'kavenegar_template_ticket'   => '',
		'kavenegar_template_lead'     => '',
		'kavenegar_template_expiry'   => '',
		'melipayamak_username'        => '',
		'melipayamak_password'        => '',
		'melipayamak_from'            => '',
		'melipayamak_body_id'         => '',
		'melipayamak_body_id_otp'     => '',
		'melipayamak_body_id_payment' => '',
		'melipayamak_body_id_ticket'  => '',
		'melipayamak_body_id_lead'    => '',
		'melipayamak_body_id_expiry'  => '',
		'turnstile_site_key'          => '',
		'turnstile_secret_key'        => '',
		'jwt_auth_enabled'            => 1,
		'jwt_access_ttl_minutes'      => 60,
		'jwt_refresh_ttl_days'        => 14,
		'jwt_cors_origins'            => '',
	);

	$saved = get_option( 'kojaqom_site_settings', array() );
	if ( ! is_array( $saved ) ) {
		$saved = array();
	}

	return wp_parse_args( $saved, $defaults );
}

/**
 * Translate internal status/type slugs to consistent Persian UI labels across Portal & CRM.
 */
function kojaqom_label( string $group, string $key ): string {
	$maps = array(
		'plan'            => array(
			'free'     => 'رایگان',
			'featured' => 'برگزیده',
			'vip'      => 'ویژه (VIP)',
		),
		'branch_status'   => array(
			'active'         => 'فعال و تاییدشده',
			'pending_review' => 'در انتظار تایید',
			'rejected'       => 'رد شده',
		),
		'ticket_status'   => array(
			'open'        => 'باز',
			'in_progress' => 'در حال بررسی',
			'answered'    => 'پاسخ داده‌شده',
			'closed'      => 'بسته',
		),
		'ticket_category' => array(
			'content_edit'      => 'ویرایش محتوا / اطلاعات',
			'blog_link_request' => 'درخواست اتصال مطالب وبلاگ به صفحه کسب‌وکار',
			'unblock_appeal'    => 'درخواست رفع مسدودیت و بررسی تخلف',
			'violation_report'  => 'گزارش تخلف کسب‌وکار (کاربر عادی)',
			'user_support'      => 'تیکت پشتیبانی کاربر',
			'claim_ownership'   => 'درخواست ثبت مالکیت',
			'billing'           => 'مالی و ارتقای پکیج',
			'event_request'     => 'ثبت رویداد یا جشنواره',
			'technical'         => 'پشتیبانی فنی',
		),
		'ticket_priority' => array(
			'normal' => 'عادی',
			'urgent' => 'فوری',
		),
		'task_priority'   => array(
			'low'    => 'عادی',
			'medium' => 'متوسط',
			'high'   => 'فوری',
		),
		'task_status'     => array(
			'new'         => 'جدید',
			'in_progress' => 'در حال انجام',
			'done'        => 'انجام‌شده',
		),
		'campaign_status' => array(
			'active' => 'فعال',
			'paused' => 'متوقف‌شده',
			'ended'  => 'خاتمه‌یافته',
		),
		'campaign_slot'   => array(
			'map_pin_vip'       => 'پین طلایی نقشه (VIP)',
			'homepage_featured' => 'برگزیده صفحه نخست',
			'category_top'      => 'صدر دسته‌بندی',
			'online_featured'   => 'برگزیده کسب‌وکارهای آنلاین',
			'online_vip'        => 'جایگاه ویژه آنلاین (VIP)',
		),
		'payment_status'  => array(
			'pending'   => 'در انتظار پرداخت',
			'paid'      => 'موفق',
			'cancelled' => 'لغوشده',
			'failed'    => 'ناموفق',
			'expired'   => 'منقضی‌شده',
		),
		'event_status'    => array(
			'upcoming' => 'پیش‌رو',
			'ongoing'  => 'در حال برگزاری',
			'ended'    => 'پایان‌یافته',
		),
		'gateway'         => array(
			'zarinpal'         => 'زرین‌پال',
			'zarinpal_sandbox' => 'زرین‌پال (آزمایشی)',
			'zibal'            => 'زیبال',
			'zibal_sandbox'    => 'زیبال (آزمایشی)',
		),
		'comm_type'       => array(
			'call'         => 'تماس تلفنی',
			'message'      => 'پیام وب‌سایت',
			'contact_form' => 'فرم تماس با ما',
			'meeting'      => 'جلسه / مذاکره',
			'note'         => 'یادداشت پیگیری',
			'sms'          => 'پیامک',
			'email'        => 'ایمیل',
			'whatsapp'     => 'واتساپ',
		),
		'log_status'      => array(
			'ok'     => 'موفق',
			'failed' => 'ناموفق',
			'info'   => 'ثبت‌شده',
		),
		'place_type'      => array(
			'business'        => 'کسب‌وکار حضوری',
			'online_business' => 'کسب‌وکار آنلاین قم',
			'landmark'        => 'جاذبه تاریخی و گردشگری',
			'service'         => 'خدمات شهری و اقامت',
		),
		'delivery_scope'  => array(
			'qom_only'        => 'ارسال درون‌شهری قم',
			'qom_and_iran'    => 'ارسال به قم و سراسر کشور',
			'digital_service' => 'خدمات آنلاین و غیرحضوری',
		),
		'offer_status'    => array(
			'pending' => 'در انتظار تایید',
			'active'  => 'فعال',
			'paused'  => 'متوقف‌شده',
			'expired' => 'منقضی‌شده',
		),
		'offer_scope'     => array(
			'in_person' => 'ویژه خرید حضوری',
			'online'    => 'ویژه سفارش آنلاین',
			'both'      => 'حضوری و آنلاین',
		),
		'collection_scope' => array(
			'physical' => 'مکان‌ها و گردشگری قم',
			'online'   => 'کسب‌وکارهای آنلاین قم',
			'mixed'    => 'ترکیبی (حضوری و آنلاین)',
		),
		'place_visibility' => array(
			'public'       => 'عمومی و فعال',
			'temp_hidden'  => 'مخفی موقت از نمایش عمومی',
			'page_blocked' => 'صفحه نمایشی مسدود',
		),
	);

	return $maps[ $group ][ $key ] ?? $key;
}

/**
 * Determine whether a `kojaqom_place` post is a Qom online business.
 */
function kojaqom_is_online_place( int $place_id ): bool {
	if ( $place_id <= 0 ) {
		return false;
	}
	return 'online_business' === (string) get_post_meta( $place_id, '_kojaqom_place_type', true );
}

/**
 * Authoritative server-side plan price (in Toman) based on place type (online vs physical).
 */
function kojaqom_get_place_plan_price( int $place_id, string $plan_type ): int {
	$settings  = kojaqom_get_site_settings();
	$is_online = kojaqom_is_online_place( $place_id );
	$plan      = sanitize_key( $plan_type );

	if ( $is_online ) {
		return 'vip' === $plan
			? max( 10000, (int) ( $settings['online_vip_plan_price'] ?? 1650000 ) )
			: max( 10000, (int) ( $settings['online_featured_plan_price'] ?? 650000 ) );
	}

	return 'vip' === $plan
		? max( 10000, (int) ( $settings['vip_plan_price'] ?? 2400000 ) )
		: max( 10000, (int) ( $settings['featured_plan_price'] ?? 950000 ) );
}

/**
 * Inspect an owner's connected places to determine whether they are online-only, physical-only, or hybrid.
 *
 * @param int             $owner_id   KojaQom owner ID.
 * @param array<int, any> $places_in  Optional pre-fetched WP_Post list to avoid extra query.
 * @return array{total:int, online_count:int, physical_count:int, is_online_only:bool, has_online:bool, has_physical:bool}
 */
function kojaqom_get_owner_business_mode( int $owner_id, ?array $places_in = null ): array {
	if ( null === $places_in ) {
		$places_in = $owner_id > 0
			? get_posts(
				array(
					'post_type'      => 'kojaqom_place',
					'post_status'    => array( 'publish', 'pending' ),
					'posts_per_page' => -1,
					'fields'         => 'ids',
					'meta_query'     => array(
						array(
							'key'   => '_kojaqom_owner_id',
							'value' => $owner_id,
						),
					),
				)
			)
			: array();
	}

	$online_count   = 0;
	$physical_count = 0;
	foreach ( (array) $places_in as $item ) {
		$pid = is_object( $item ) && isset( $item->ID ) ? (int) $item->ID : (int) $item;
		if ( $pid <= 0 ) {
			continue;
		}
		if ( kojaqom_is_online_place( $pid ) ) {
			++$online_count;
		} else {
			++$physical_count;
		}
	}

	$total = $online_count + $physical_count;
	return array(
		'total'          => $total,
		'online_count'   => $online_count,
		'physical_count' => $physical_count,
		'is_online_only' => ( $online_count > 0 && 0 === $physical_count ),
		'has_online'     => ( $online_count > 0 ),
		'has_physical'   => ( $physical_count > 0 ),
	);
}

/**
 * Check if a place is currently open based on its `_kojaqom_working_hours` JSON meta.
 * Handles overnight schedules crossing midnight (e.g., 18:00 to 02:00).
 */
function kojaqom_core_is_place_open_now( int $post_id ): bool {
	$raw = (string) get_post_meta( $post_id, '_kojaqom_working_hours', true );
	if ( '' === $raw ) {
		return true;
	}
	$hours = json_decode( $raw, true );
	if ( ! is_array( $hours ) ) {
		return true;
	}

	$now      = wp_date( 'H:i' );
	$day_key  = strtolower( wp_date( 'l' ) );
	$prev_key = strtolower( wp_date( 'l', time() - DAY_IN_SECONDS ) );

	if ( ! empty( $hours[ $prev_key ] ) && empty( $hours[ $prev_key ]['closed'] ) ) {
		$p_open  = (string) ( $hours[ $prev_key ]['open'] ?? '00:00' );
		$p_close = (string) ( $hours[ $prev_key ]['close'] ?? '23:59' );
		if ( '00:00' !== $p_close && $p_close < $p_open && $now <= $p_close ) {
			return true;
		}
	}

	if ( empty( $hours[ $day_key ] ) || ! empty( $hours[ $day_key ]['closed'] ) ) {
		return false;
	}

	$open  = (string) ( $hours[ $day_key ]['open'] ?? '00:00' );
	$close = (string) ( $hours[ $day_key ]['close'] ?? '23:59' );
	if ( '00:00' === $close ) {
		$close = '23:59';
	}

	if ( $close < $open ) {
		return $now >= $open;
	}

	return $now >= $open && $now <= $close;
}

/**
 * Default Plan Entitlements, Quotas, Duration & Ticks Matrix for all 6 tiers (Physical + Online).
 *
 * @return array<string, array<string, mixed>>
 */
function kojaqom_get_default_plan_entitlements(): array {
	return array(
		'physical_free'     => array(
			'label'                  => 'حضوری — پایه (رایگان)',
			'duration_days'          => 30,
			'max_gallery'            => 3,
			'max_branches'           => 1,
			'max_offers'             => 0,
			'can_reply_reviews'      => 1,
			'can_urgent_ticket'      => 0,
			'has_gold_tick'          => 0,
			'has_blue_tick_included' => 0,
		),
		'physical_featured' => array(
			'label'                  => 'حضوری — برگزیده (Featured)',
			'duration_days'          => 30,
			'max_gallery'            => 8,
			'max_branches'           => 3,
			'max_offers'             => 2,
			'can_reply_reviews'      => 1,
			'can_urgent_ticket'      => 1,
			'has_gold_tick'          => 0,
			'has_blue_tick_included' => 0,
		),
		'physical_vip'      => array(
			'label'                  => 'حضوری — ویژه VIP',
			'duration_days'          => 30,
			'max_gallery'            => 15,
			'max_branches'           => 10,
			'max_offers'             => 6,
			'can_reply_reviews'      => 1,
			'can_urgent_ticket'      => 1,
			'has_gold_tick'          => 1,
			'has_blue_tick_included' => 0,
		),
		'online_free'       => array(
			'label'                  => 'آنلاین — پایه (رایگان)',
			'duration_days'          => 30,
			'max_gallery'            => 3,
			'max_branches'           => 0,
			'max_offers'             => 0,
			'can_reply_reviews'      => 1,
			'can_urgent_ticket'      => 0,
			'has_gold_tick'          => 0,
			'has_blue_tick_included' => 0,
		),
		'online_featured'   => array(
			'label'                  => 'آنلاین — برگزیده آنلاین',
			'duration_days'          => 30,
			'max_gallery'            => 8,
			'max_branches'           => 0,
			'max_offers'             => 3,
			'can_reply_reviews'      => 1,
			'can_urgent_ticket'      => 1,
			'has_gold_tick'          => 0,
			'has_blue_tick_included' => 0,
		),
		'online_vip'        => array(
			'label'                  => 'آنلاین — VIP آنلاین',
			'duration_days'          => 30,
			'max_gallery'            => 15,
			'max_branches'           => 0,
			'max_offers'             => 8,
			'can_reply_reviews'      => 1,
			'can_urgent_ticket'      => 1,
			'has_gold_tick'          => 1,
			'has_blue_tick_included' => 0,
		),
	);
}

/**
 * Sanitize submitted Plan Entitlements Matrix values safely with bounds clamping.
 *
 * @param array<string, mixed> $raw Raw posted matrix keyed by tier key.
 * @return array<string, array<string, mixed>>
 */
function kojaqom_sanitize_plan_entitlements( array $raw ): array {
	$defaults = kojaqom_get_default_plan_entitlements();
	$clean    = array();

	foreach ( $defaults as $tier_key => $def ) {
		$src       = isset( $raw[ $tier_key ] ) && is_array( $raw[ $tier_key ] ) ? $raw[ $tier_key ] : array();
		$is_online = 0 === strpos( $tier_key, 'online_' );

		$duration = isset( $src['duration_days'] ) ? (int) $src['duration_days'] : (int) $def['duration_days'];
		$gallery  = isset( $src['max_gallery'] ) ? (int) $src['max_gallery'] : (int) $def['max_gallery'];
		$branches = $is_online ? 0 : ( isset( $src['max_branches'] ) ? (int) $src['max_branches'] : (int) $def['max_branches'] );
		$offers   = isset( $src['max_offers'] ) ? (int) $src['max_offers'] : (int) $def['max_offers'];

		$clean[ $tier_key ] = array(
			'label'                  => (string) $def['label'],
			'duration_days'          => max( 1, min( 365, $duration ) ),
			'max_gallery'            => max( 0, min( 30, $gallery ) ),
			'max_branches'           => $is_online ? 0 : max( 0, min( 50, $branches ) ),
			'max_offers'             => max( 0, min( 30, $offers ) ),
			'can_reply_reviews'      => ! empty( $src['can_reply_reviews'] ) ? 1 : 0,
			'can_urgent_ticket'      => ! empty( $src['can_urgent_ticket'] ) ? 1 : 0,
			'has_gold_tick'          => ! empty( $src['has_gold_tick'] ) ? 1 : 0,
			'has_blue_tick_included' => ! empty( $src['has_blue_tick_included'] ) ? 1 : 0,
		);
	}

	return $clean;
}

/**
 * Retrieve active Plan Entitlements Matrix merged with defaults.
 *
 * @return array<string, array<string, mixed>>
 */
function kojaqom_get_plan_entitlements(): array {
	$defaults = kojaqom_get_default_plan_entitlements();
	$saved    = get_option( 'kojaqom_plan_entitlements', array() );
	if ( ! is_array( $saved ) || empty( $saved ) ) {
		return $defaults;
	}

	$merged = array();
	foreach ( $defaults as $tier_key => $def ) {
		$row               = isset( $saved[ $tier_key ] ) && is_array( $saved[ $tier_key ] ) ? array_merge( $def, $saved[ $tier_key ] ) : $def;
		$row['label']      = (string) $def['label'];
		$is_online         = 0 === strpos( $tier_key, 'online_' );
		$row['max_branches'] = $is_online ? 0 : max( 0, min( 50, (int) $row['max_branches'] ) );
		$row['duration_days'] = max( 1, min( 365, (int) $row['duration_days'] ) );
		$row['max_gallery']   = max( 0, min( 30, (int) $row['max_gallery'] ) );
		$row['max_offers']    = max( 0, min( 30, (int) $row['max_offers'] ) );
		$merged[ $tier_key ]  = $row;
	}

	return $merged;
}

/**
 * Resolve a place's effective active plan (`free`, `featured`, or `vip`).
 * Respects non-expired owner subscription and non-expired place promotion flags.
 */
function kojaqom_get_place_effective_plan( int $place_id ): string {
	if ( $place_id <= 0 ) {
		return 'free';
	}
	$rank = array(
		'free'     => 0,
		'featured' => 1,
		'vip'      => 2,
	);
	$best = 'free';
	$now  = function_exists( 'current_time' ) ? current_time( 'mysql' ) : gmdate( 'Y-m-d H:i:s' );

	// 1. Check place-level flags (respecting promotion expiry date if set).
	$promo_exp = trim( (string) get_post_meta( $place_id, '_kojaqom_promotion_expires_at', true ) );
	$promo_ok  = ( '' === $promo_exp || substr( $promo_exp, 0, 10 ) >= substr( $now, 0, 10 ) );
	if ( $promo_ok ) {
		if ( '1' === (string) get_post_meta( $place_id, '_kojaqom_is_promoted', true ) ) {
			$best = 'vip';
		} elseif ( '1' === (string) get_post_meta( $place_id, '_kojaqom_is_featured', true ) ) {
			$best = 'featured';
		}
	}

	// 2. Check linked CRM owner subscription if active and non-expired.
	$owner_id = absint( get_post_meta( $place_id, '_kojaqom_owner_id', true ) );
	if ( $owner_id > 0 ) {
		global $wpdb;
		if ( isset( $wpdb ) && is_object( $wpdb ) && function_exists( 'kojaqom_get_tables' ) ) {
			$t     = kojaqom_get_tables();
			$owner = $wpdb->get_row( $wpdb->prepare( "SELECT plan_type, plan_expires_at FROM {$t['owners']} WHERE id = %d", $owner_id ) );
			if ( $owner ) {
				$o_plan = sanitize_key( (string) ( $owner->plan_type ?? 'free' ) );
				$o_exp  = trim( (string) ( $owner->plan_expires_at ?? '' ) );
				$o_ok   = ( 'free' === $o_plan || '' === $o_exp || $o_exp >= $now );
				if ( $o_ok && isset( $rank[ $o_plan ] ) && $rank[ $o_plan ] > $rank[ $best ] ) {
					$best = $o_plan;
				}
			}
		}
	}

	return $best;
}

/**
 * Retrieve entitlements array for a given place (or specific plan override such as during checkout).
 *
 * @return array<string, mixed>
 */
function kojaqom_get_place_plan_entitlements( int $place_id, ?string $plan_override = null ): array {
	$matrix    = kojaqom_get_plan_entitlements();
	$is_online = kojaqom_is_online_place( $place_id );
	$plan      = null !== $plan_override ? sanitize_key( $plan_override ) : kojaqom_get_place_effective_plan( $place_id );
	if ( ! in_array( $plan, array( 'free', 'featured', 'vip' ), true ) ) {
		$plan = 'free';
	}
	$tier_key = ( $is_online ? 'online_' : 'physical_' ) . $plan;
	return $matrix[ $tier_key ] ?? $matrix['physical_free'];
}

/**
 * Retrieve entitlements array for a CRM owner (used for owner-level checks such as branches or tickets).
 *
 * @return array<string, mixed>
 */
function kojaqom_get_owner_effective_entitlements( int $owner_id, ?bool $is_online_override = null ): array {
	$matrix = kojaqom_get_plan_entitlements();
	$plan   = 'free';
	$now    = function_exists( 'current_time' ) ? current_time( 'mysql' ) : gmdate( 'Y-m-d H:i:s' );

	if ( $owner_id > 0 ) {
		global $wpdb;
		if ( isset( $wpdb ) && is_object( $wpdb ) && function_exists( 'kojaqom_get_tables' ) ) {
			$t     = kojaqom_get_tables();
			$owner = $wpdb->get_row( $wpdb->prepare( "SELECT plan_type, plan_expires_at FROM {$t['owners']} WHERE id = %d", $owner_id ) );
			if ( $owner ) {
				$o_plan = sanitize_key( (string) ( $owner->plan_type ?? 'free' ) );
				$o_exp  = trim( (string) ( $owner->plan_expires_at ?? '' ) );
				if ( in_array( $o_plan, array( 'featured', 'vip' ), true ) && ( '' === $o_exp || $o_exp >= $now ) ) {
					$plan = $o_plan;
				}
			}
		}
	}

	if ( null === $is_online_override ) {
		$mode      = kojaqom_get_owner_business_mode( $owner_id );
		$is_online = ! empty( $mode['is_online_only'] );
	} else {
		$is_online = $is_online_override;
	}

	$tier_key = ( $is_online ? 'online_' : 'physical_' ) . $plan;
	return $matrix[ $tier_key ] ?? $matrix['physical_free'];
}

/**
 * Determine whether a place displays the Blue Tick (verified business) and/or Gold Tick (plan-enabled or manual).
 * Memoized per-request to keep archive/grid rendering fast.
 *
 * @return array{blue:bool, gold:bool}
 */
function kojaqom_get_place_ticks( int $place_id, bool $bypass_cache = false ): array {
	static $cache = array();
	if ( $place_id <= 0 ) {
		return array( 'blue' => false, 'gold' => false );
	}
	if ( ! $bypass_cache && isset( $cache[ $place_id ] ) ) {
		return $cache[ $place_id ];
	}

	$blue = ( '1' === (string) get_post_meta( $place_id, '_kojaqom_blue_tick', true ) );
	$gold = ( '1' === (string) get_post_meta( $place_id, '_kojaqom_gold_tick', true ) );

	$owner_id = absint( get_post_meta( $place_id, '_kojaqom_owner_id', true ) );
	if ( ! $blue && $owner_id > 0 ) {
		global $wpdb;
		if ( isset( $wpdb ) && is_object( $wpdb ) && function_exists( 'kojaqom_get_tables' ) ) {
			$t        = kojaqom_get_tables();
			$verified = (int) $wpdb->get_var( $wpdb->prepare( "SELECT verified FROM {$t['owners']} WHERE id = %d", $owner_id ) );
			if ( 1 === $verified ) {
				$blue = true;
			}
		}
	}

	$ent = kojaqom_get_place_plan_entitlements( $place_id );
	if ( ! empty( $ent['has_gold_tick'] ) ) {
		$gold = true;
	}
	if ( ! empty( $ent['has_blue_tick_included'] ) ) {
		$blue = true;
	}

	$res                = array( 'blue' => $blue, 'gold' => $gold );
	$cache[ $place_id ] = $res;
	return $res;
}

/**
 * Render crisp inline SVG Blue & Gold verification ticks for cards, single place pages, and portal headers.
 */
function kojaqom_render_place_ticks_html( int $place_id, string $size = 'sm' ): string {
	$ticks = kojaqom_get_place_ticks( $place_id );
	if ( ! $ticks['blue'] && ! $ticks['gold'] ) {
		return '';
	}
	$cls = 'lg' === $size ? 'kq-ticks kq-ticks-lg' : 'kq-ticks kq-ticks-sm';
	$out = '<span class="' . esc_attr( $cls ) . '">';
	if ( $ticks['blue'] ) {
		$out .= '<span class="kq-tick kq-tick-blue" title="کسب‌وکار تاییدشده کجاقم (تیک آبی)" aria-label="کسب‌وکار تاییدشده کجاقم">'
			. '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2l2.39 1.73 2.94-.22 1.15 2.72 2.72 1.15-.22 2.94L22 12l-1.73 2.39.22 2.94-2.72 1.15-1.15 2.72-2.94-.22L12 22l-2.39-1.73-2.94.22-1.15-2.72-2.72-1.15.22-2.94L2 12l1.73-2.39-.22-2.94 2.72-1.15 1.15-2.72 2.94.22L12 2zm-1.15 13.75l5.4-5.4-1.41-1.41-3.99 3.99-1.7-1.7-1.41 1.41 3.11 3.11z"/></svg>'
			. '</span>';
	}
	if ( $ticks['gold'] ) {
		$out .= '<span class="kq-tick kq-tick-gold" title="دارنده نشان طلایی ویژه کجاقم (تیک طلایی)" aria-label="دارنده نشان طلایی ویژه کجاقم">'
			. '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2l2.39 1.73 2.94-.22 1.15 2.72 2.72 1.15-.22 2.94L22 12l-1.73 2.39.22 2.94-2.72 1.15-1.15 2.72-2.94-.22L12 22l-2.39-1.73-2.94.22-1.15-2.72-2.72-1.15.22-2.94L2 12l1.73-2.39-.22-2.94 2.72-1.15 1.15-2.72 2.94.22L12 2zm-1.15 13.75l5.4-5.4-1.41-1.41-3.99 3.99-1.7-1.7-1.41 1.41 3.11 3.11z"/></svg>'
			. '</span>';
	}
	$out .= '</span>';
	return $out;
}

/**
 * Fetch active non-expired timed offers/coupons for a specific place.
 *
 * @return array<int, object>
 */
function kojaqom_get_active_offers_for_place( int $place_id, int $limit = 5 ): array {
	static $cache = array();
	if ( $place_id <= 0 ) {
		return array();
	}
	$ck = $place_id . ':' . $limit;
	if ( isset( $cache[ $ck ] ) ) {
		return $cache[ $ck ];
	}
	global $wpdb;
	if ( ! isset( $wpdb ) || ! is_object( $wpdb ) || ! function_exists( 'kojaqom_get_tables' ) ) {
		return array();
	}
	$t    = kojaqom_get_tables();
	$now  = function_exists( 'current_time' ) ? current_time( 'mysql' ) : gmdate( 'Y-m-d H:i:s' );
	$rows = (array) $wpdb->get_results(
		$wpdb->prepare(
			"SELECT * FROM {$t['offers']} WHERE place_id = %d AND status = 'active' AND (starts_at IS NULL OR starts_at <= %s) AND expires_at >= %s ORDER BY expires_at ASC LIMIT %d",
			$place_id,
			$now,
			$now,
			max( 1, min( 20, $limit ) )
		)
	);
	$cache[ $ck ] = $rows;
	return $rows;
}

/**
 * Return default homepage section layout config.
 *
 * @return array<int, array<string, mixed>>
 */
function kojaqom_get_default_homepage_sections(): array {
	return array(
		array( 'key' => 'hero', 'title' => 'بخش جستجوی اصلی', 'subtitle' => 'کشف بهترین مکان‌ها، جاذبه‌ها و کسب‌وکارهای قم', 'enabled' => true, 'order' => 1, 'limit' => 1 ),
		array( 'key' => 'categories', 'title' => 'دسته‌بندی‌های محبوب', 'subtitle' => 'کاوش سریع بر اساس موضوع در سطح شهر قم', 'enabled' => true, 'order' => 2, 'limit' => 6 ),
		array( 'key' => 'featured_places', 'title' => 'مکان‌های برگزیده قم', 'subtitle' => 'منتخب تحریریه و محبوب‌ترین نقاط شهر', 'enabled' => true, 'order' => 3, 'limit' => 6 ),
		array( 'key' => 'online_businesses', 'title' => 'کسب‌وکارها و فروشگاه‌های آنلاین قم', 'subtitle' => 'فروشگاه‌های اینترنتی، پیج‌های معتبر و خدمات غیرحضوری شهر قم', 'enabled' => true, 'order' => 4, 'limit' => 6 ),
		array( 'key' => 'collections', 'title' => 'کالکشن‌ها و راهنماهای موضوعی قم', 'subtitle' => 'لیست‌های پیشنهادی و دست‌چین‌شده برای گردشگران و شهروندان قم', 'enabled' => true, 'order' => 5, 'limit' => 4 ),
		array( 'key' => 'special_offers', 'title' => 'تخفیف‌ها، کوپن‌ها و پیشنهادهای ویژه', 'subtitle' => 'کدهای تخفیف زمان‌دار و کسب‌وکارهای ویژه قم', 'enabled' => true, 'order' => 6, 'limit' => 4 ),
		array( 'key' => 'recent_places', 'title' => 'تازه‌ترین مکان‌های ثبت‌شده', 'subtitle' => 'جدیدترین کسب‌وکارها و جاذبه‌های اضافه‌شده به کجاقم', 'enabled' => true, 'order' => 7, 'limit' => 6 ),
		array( 'key' => 'events', 'title' => 'رویدادها و جشنواره‌های پیش‌رو', 'subtitle' => 'تازه‌ترین برنامه‌های فرهنگی، هنری و طبیعت‌گردی قم', 'enabled' => true, 'order' => 8, 'limit' => 3 ),
		array( 'key' => 'banner', 'title' => 'بنر ثبت کسب‌وکار و پنل اصناف', 'subtitle' => 'صفحه اختصاصی کسب‌وکار خود را در کجاقم بسازید', 'enabled' => true, 'order' => 9, 'limit' => 1 ),
		array( 'key' => 'neighborhoods', 'title' => 'محله‌های شاخص شهر قم', 'subtitle' => 'از بافت تاریخی حرم تا کافه‌های سالاریه و بلوار امین', 'enabled' => true, 'order' => 10, 'limit' => 8 ),
		array( 'key' => 'articles', 'title' => 'راهنماها و مجله شهری قم', 'subtitle' => 'مقالات کاربردی گردشگری، سوغات و معرفی محله‌ها', 'enabled' => true, 'order' => 11, 'limit' => 3 ),
		array( 'key' => 'map_teaser', 'title' => 'نقشه تعاملی هوشمند شهر قم', 'subtitle' => 'جستجوی مکان‌ها بر اساس موقعیت مکانی و فاصله', 'enabled' => true, 'order' => 12, 'limit' => 1 ),
	);
}

/**
 * Return homepage section layout config merged with saved order/visibility.
 * Automatically appends newly introduced default sections (e.g. `online_businesses`) on upgrades.
 *
 * @return array<int, array<string, mixed>>
 */
function kojaqom_get_homepage_sections(): array {
	$defaults = kojaqom_get_default_homepage_sections();
	$saved    = get_option( 'kojaqom_homepage_sections', array() );
	if ( ! is_array( $saved ) || empty( $saved ) ) {
		return $defaults;
	}

	$existing_keys = array();
	foreach ( $saved as $sec ) {
		if ( ! empty( $sec['key'] ) ) {
			$existing_keys[ (string) $sec['key'] ] = true;
		}
	}
	foreach ( $defaults as $def_sec ) {
		$dk = (string) ( $def_sec['key'] ?? '' );
		if ( '' !== $dk && ! isset( $existing_keys[ $dk ] ) ) {
			$saved[] = $def_sec;
		}
	}

	usort(
		$saved,
		static function ( $a, $b ) {
			return (int) ( $a['order'] ?? 99 ) <=> (int) ( $b['order'] ?? 99 );
		}
	);

	return $saved;
}

/**
 * Automatically create all 13 required WordPress pages on activation if not present.
 */
function kojaqom_core_create_required_pages(): void {
	$pages = array(
		'online_businesses' => array(
			'title'   => 'کسب‌وکارهای آنلاین قم',
			'slug'    => 'online-businesses',
			'content' => '[kojaqom_online_businesses]',
		),
		'map'             => array(
			'title'   => 'نقشه هوشمند قم',
			'slug'    => 'qom-map',
			'content' => '[kojaqom_map]',
		),
		'submit_place'    => array(
			'title'   => 'ثبت مکان و کسب‌وکار',
			'slug'    => 'submit-place',
			'content' => '[kojaqom_submit_place]',
		),
		'business_portal' => array(
			'title'   => 'پنل صاحبان کسب‌وکار',
			'slug'    => 'business-portal',
			'content' => '[kojaqom_business_portal]',
		),
		'offers'          => array(
			'title'   => 'پیشنهادهای ویژه',
			'slug'    => 'special-offers',
			'content' => '[kojaqom_offers]',
		),
		'advertising'     => array(
			'title'   => 'تبلیغات و جایگاه‌های ویژه',
			'slug'    => 'advertising',
			'content' => '[kojaqom_advertising]',
		),
		'bookmarks'       => array(
			'title'   => 'نشان‌شده‌های من',
			'slug'    => 'bookmarks',
			'content' => '[kojaqom_bookmarks]',
		),
		'contact'         => array(
			'title'   => 'تماس با ما',
			'slug'    => 'contact-us',
			'content' => '[kojaqom_contact]',
		),
		'account'         => array(
			'title'   => 'حساب کاربری',
			'slug'    => 'my-account',
			'content' => '[kojaqom_user_account]',
		),
		'user_tickets'    => array(
			'title'   => 'تیکت‌ها و گزارش تخلف',
			'slug'    => 'user-tickets',
			'content' => '[kojaqom_user_tickets]',
		),
		'brands'          => array(
			'title'   => 'برندها و شعب معتبر قم',
			'slug'    => 'brands',
			'content' => '[kojaqom_brand_profile]',
		),
		'about'           => array(
			'title'   => 'درباره کجاقم',
			'slug'    => 'about-kojaqom',
			'content' => '[kojaqom_about]',
		),
		'guide'           => array(
			'title'   => 'راهنمای استفاده از کجاقم',
			'slug'    => 'user-guide',
			'content' => '[kojaqom_guide]',
		),
		'terms'           => array(
			'title'   => 'قوانین و حریم خصوصی',
			'slug'    => 'terms-privacy',
			'content' => '[kojaqom_terms]',
		),
	);

	$saved_ids = get_option( 'kojaqom_page_ids', array() );
	if ( ! is_array( $saved_ids ) ) {
		$saved_ids = array();
	}

	foreach ( $pages as $key => $page ) {
		$existing_id = isset( $saved_ids[ $key ] ) ? (int) $saved_ids[ $key ] : 0;
		if ( $existing_id > 0 && get_post_status( $existing_id ) ) {
			continue;
		}

		$found = get_page_by_path( $page['slug'] );
		if ( $found instanceof WP_Post ) {
			$saved_ids[ $key ] = $found->ID;
			continue;
		}

		$new_id = wp_insert_post(
			array(
				'post_title'   => $page['title'],
				'post_name'    => $page['slug'],
				'post_content' => $page['content'],
				'post_status'  => 'publish',
				'post_type'    => 'page',
			)
		);

		if ( ! is_wp_error( $new_id ) && $new_id > 0 ) {
			$saved_ids[ $key ] = (int) $new_id;
		}
	}

	update_option( 'kojaqom_page_ids', $saved_ids );
}

/**
 * Helper to fetch URL of a core plugin-created page.
 */
function kojaqom_get_page_url( string $key, string $fallback_slug = '' ): string {
	$saved_ids = get_option( 'kojaqom_page_ids', array() );
	if ( is_array( $saved_ids ) && ! empty( $saved_ids[ $key ] ) ) {
		$permalink = get_permalink( (int) $saved_ids[ $key ] );
		if ( $permalink ) {
			return $permalink;
		}
	}

	if ( '' !== $fallback_slug ) {
		return home_url( '/' . ltrim( $fallback_slug, '/' ) . '/' );
	}

	return home_url( '/' );
}

/**
 * Activation routine.
 */
function kojaqom_core_activate(): void {
	kojaqom_core_install_tables();
	kojaqom_core_register_roles();
	kojaqom_core_register_cpts_and_taxonomies();
	kojaqom_core_create_required_pages();
	kojaqom_crm_schedule_cron();
	flush_rewrite_rules();
}
register_activation_hook( __FILE__, 'kojaqom_core_activate' );

/**
 * Deactivation routine.
 */
function kojaqom_core_deactivate(): void {
	kojaqom_crm_unschedule_cron();
	flush_rewrite_rules();
}
register_deactivation_hook( __FILE__, 'kojaqom_core_deactivate' );

/**
 * Detect automated bots/crawlers so business page views stay authentic.
 */
function kojaqom_is_bot_request(): bool {
	$ua = strtolower( trim( (string) ( $_SERVER['HTTP_USER_AGENT'] ?? '' ) ) );
	if ( '' === $ua ) {
		return true;
	}
	$bot_tokens = array(
		'bot', 'crawl', 'spider', 'slurp', 'bingpreview', 'facebookexternalhit',
		'whatsapp', 'telegrambot', 'curl/', 'wget/', 'python-requests',
		'headlesschrome', 'lighthouse', 'gtmetrix', 'pingdom', 'uptimerobot',
		'ahrefs', 'semrush', 'mj12bot', 'dotbot', 'yandex', 'baiduspider',
	);
	foreach ( $bot_tokens as $tok ) {
		if ( false !== strpos( $ua, $tok ) ) {
			return true;
		}
	}
	return false;
}

/**
 * Record an authentic, deduplicated place view or interaction click into `place_geo` AND `place_daily_stats`.
 *
 * Shared IP+place+metric cooldown prevents double-counting between server-side `template_redirect`
 * and client-side REST beacon (while still tracking real visits when cPanel page caching is active).
 */
function kojaqom_record_place_metric( int $place_id, string $metric = 'view', bool $dedup = true ): bool {
	if ( $place_id <= 0 || 'kojaqom_place' !== get_post_type( $place_id ) || 'publish' !== get_post_status( $place_id ) ) {
		return false;
	}

	$col_map = array(
		'view'   => 'views_count',
		'phone'  => 'phone_clicks',
		'map'    => 'map_clicks',
		'social' => 'social_clicks',
	);
	if ( ! isset( $col_map[ $metric ] ) ) {
		return false;
	}

	if ( 'view' === $metric ) {
		if ( kojaqom_is_bot_request() ) {
			return false;
		}
		if ( function_exists( 'is_preview' ) && is_preview() ) {
			return false;
		}
		if ( function_exists( 'is_user_logged_in' ) && is_user_logged_in() ) {
			// Skip admin/editor previews and the business owner viewing their own listing so counts remain authentic.
			if ( current_user_can( 'kojaqom_access_crm' ) || current_user_can( 'edit_post', $place_id ) ) {
				return false;
			}
			$place_owner_id = (int) get_post_meta( $place_id, '_kojaqom_owner_id', true );
			if ( $place_owner_id > 0 && function_exists( 'kojaqom_get_owner_by_wp_user' ) ) {
				$cur_owner = kojaqom_get_owner_by_wp_user( get_current_user_id() );
				if ( $cur_owner && (int) $cur_owner->id === $place_owner_id ) {
					return false;
				}
			}
		}
	}

	if ( $dedup && function_exists( 'kojaqom_get_client_ip' ) ) {
		$ip       = kojaqom_get_client_ip();
		$cooldown = 'view' === $metric ? 1800 : 120;
		$dedup_k  = 'kq_trk_' . md5( $ip . '|' . $place_id . '|' . $metric );
		if ( get_transient( $dedup_k ) ) {
			return false;
		}
		set_transient( $dedup_k, 1, $cooldown );
	}

	global $wpdb;
	$t      = kojaqom_get_tables();
	$column = $col_map[ $metric ];
	$today  = function_exists( 'current_time' ) ? current_time( 'Y-m-d' ) : gmdate( 'Y-m-d' );

	// Ensure place_geo row exists before incrementing.
	$exists = (int) $wpdb->get_var( $wpdb->prepare( "SELECT COUNT(*) FROM {$t['place_geo']} WHERE place_id = %d", $place_id ) );
	if ( 0 === $exists && function_exists( 'kojaqom_sync_place_geo_row' ) ) {
		kojaqom_sync_place_geo_row( $place_id );
	}

	// phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
	$wpdb->query( $wpdb->prepare( "UPDATE {$t['place_geo']} SET {$column} = {$column} + 1 WHERE place_id = %d", $place_id ) );

	// Atomic daily rollup insert/increment.
	// phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
	$wpdb->query(
		$wpdb->prepare(
			"INSERT INTO {$t['place_daily_stats']} (place_id, stat_date, {$column}) VALUES (%d, %s, 1)
			 ON DUPLICATE KEY UPDATE {$column} = {$column} + 1",
			$place_id,
			$today
		)
	);

	// Sync active VIP campaign impressions/clicks.
	if ( 'view' === $metric ) {
		$wpdb->query( $wpdb->prepare( "UPDATE {$t['campaigns']} SET impressions = impressions + 1 WHERE place_id = %d AND status = 'active'", $place_id ) );
	} else {
		$wpdb->query( $wpdb->prepare( "UPDATE {$t['campaigns']} SET clicks = clicks + 1 WHERE place_id = %d AND status = 'active'", $place_id ) );
	}

	return true;
}

/**
 * Return real page view & click analytics for a set of owned places (today, 7d, 30d, 14-day series & per-place breakdown).
 *
 * @param array<int, int> $place_ids Owned `kojaqom_place` IDs.
 * @return array<string, mixed>
 */
function kojaqom_get_owner_views_analytics( array $place_ids ): array {
	$place_ids = array_values( array_unique( array_filter( array_map( 'absint', $place_ids ) ) ) );
	$empty     = array(
		'views_today' => 0,
		'views_7d'    => 0,
		'views_30d'   => 0,
		'daily_14'    => array(),
		'per_place'   => array(),
	);
	if ( empty( $place_ids ) ) {
		return $empty;
	}

	global $wpdb;
	$t            = kojaqom_get_tables();
	$placeholders = implode( ',', array_fill( 0, count( $place_ids ), '%d' ) );
	$now_ts       = function_exists( 'current_time' ) ? (int) current_time( 'timestamp' ) : time();
	$today        = gmdate( 'Y-m-d', $now_ts );
	$d7           = gmdate( 'Y-m-d', $now_ts - 6 * DAY_IN_SECONDS );
	$d14          = gmdate( 'Y-m-d', $now_ts - 13 * DAY_IN_SECONDS );
	$d30          = gmdate( 'Y-m-d', $now_ts - 29 * DAY_IN_SECONDS );

	// 1. Aggregate totals from daily table.
	// phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
	$agg = $wpdb->get_row(
		$wpdb->prepare(
			"SELECT
				COALESCE(SUM(CASE WHEN stat_date = %s THEN views_count ELSE 0 END), 0) AS views_today,
				COALESCE(SUM(CASE WHEN stat_date >= %s THEN views_count ELSE 0 END), 0) AS views_7d,
				COALESCE(SUM(CASE WHEN stat_date >= %s THEN views_count ELSE 0 END), 0) AS views_30d
			 FROM {$t['place_daily_stats']}
			 WHERE place_id IN ({$placeholders}) AND stat_date >= %s",
			...array_merge( array( $today, $d7, $d30 ), $place_ids, array( $d30 ) )
		)
	);

	// 2. Last 14 days daily series.
	// phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
	$day_rows = $wpdb->get_results(
		$wpdb->prepare(
			"SELECT stat_date, COALESCE(SUM(views_count), 0) AS v
			 FROM {$t['place_daily_stats']}
			 WHERE place_id IN ({$placeholders}) AND stat_date >= %s
			 GROUP BY stat_date
			 ORDER BY stat_date ASC",
			...array_merge( $place_ids, array( $d14 ) )
		)
	);
	$by_day = array();
	foreach ( (array) $day_rows as $dr ) {
		$by_day[ (string) $dr->stat_date ] = (int) $dr->v;
	}
	$daily_14 = array();
	for ( $i = 13; $i >= 0; $i-- ) {
		$dt         = gmdate( 'Y-m-d', $now_ts - $i * DAY_IN_SECONDS );
		$jalali_lbl = function_exists( 'kojaqom_jdate' ) ? kojaqom_jdate( $dt ) : $dt;
		$short_lbl  = mb_substr( $jalali_lbl, 5 );
		$daily_14[] = array(
			'date'  => $dt,
			'label' => $short_lbl,
			'full'  => $jalali_lbl,
			'views' => (int) ( $by_day[ $dt ] ?? 0 ),
		);
	}

	// 3. Per-place total + last 30d views.
	// phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
	$geo_rows = $wpdb->get_results(
		$wpdb->prepare(
			"SELECT place_id, views_count, phone_clicks, map_clicks, social_clicks
			 FROM {$t['place_geo']}
			 WHERE place_id IN ({$placeholders})",
			...$place_ids
		)
	);
	// phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
	$d30_rows = $wpdb->get_results(
		$wpdb->prepare(
			"SELECT place_id,
				COALESCE(SUM(CASE WHEN stat_date = %s THEN views_count ELSE 0 END), 0) AS views_today,
				COALESCE(SUM(views_count), 0) AS views_30d
			 FROM {$t['place_daily_stats']}
			 WHERE place_id IN ({$placeholders}) AND stat_date >= %s
			 GROUP BY place_id",
			...array_merge( array( $today ), $place_ids, array( $d30 ) )
		)
	);
	$d30_map = array();
	foreach ( (array) $d30_rows as $r ) {
		$d30_map[ (int) $r->place_id ] = array(
			'today' => (int) $r->views_today,
			'd30'   => (int) $r->views_30d,
		);
	}
	$per_place = array();
	foreach ( $place_ids as $pid ) {
		$per_place[ $pid ] = array(
			'views_total' => 0,
			'views_today' => (int) ( $d30_map[ $pid ]['today'] ?? 0 ),
			'views_30d'   => (int) ( $d30_map[ $pid ]['d30'] ?? 0 ),
			'phones'      => 0,
			'maps'        => 0,
			'social'      => 0,
		);
	}
	foreach ( (array) $geo_rows as $gr ) {
		$pid = (int) $gr->place_id;
		if ( isset( $per_place[ $pid ] ) ) {
			$per_place[ $pid ]['views_total'] = (int) $gr->views_count;
			$per_place[ $pid ]['phones']      = (int) $gr->phone_clicks;
			$per_place[ $pid ]['maps']        = (int) $gr->map_clicks;
			$per_place[ $pid ]['social']      = (int) $gr->social_clicks;
		}
	}

	return array(
		'views_today' => $agg ? (int) $agg->views_today : 0,
		'views_7d'    => $agg ? (int) $agg->views_7d : 0,
		'views_30d'   => $agg ? (int) $agg->views_30d : 0,
		'daily_14'    => $daily_14,
		'per_place'   => $per_place,
	);
}

/**
 * Return related published blog posts (`post`) and magazine articles (`kojaqom_article`) linked to a business page.
 *
 * @return array<int, WP_Post>
 */
function kojaqom_get_related_blog_posts( int $place_id ): array {
	if ( $place_id <= 0 ) {
		return array();
	}
	$raw = (string) get_post_meta( $place_id, '_kojaqom_related_blog_ids', true );
	$ids = array_values( array_unique( array_filter( array_map( 'absint', explode( ',', $raw ) ) ) ) );
	if ( empty( $ids ) ) {
		return array();
	}
	$posts = get_posts(
		array(
			'post_type'      => array( 'post', 'kojaqom_article' ),
			'post_status'    => 'publish',
			'post__in'       => $ids,
			'orderby'        => 'post__in',
			'posts_per_page' => count( $ids ),
			'no_found_rows'  => true,
		)
	);
	return is_array( $posts ) ? $posts : array();
}

/**
 * Extract valid same-site blog/magazine URLs from freeform text and resolve them to published post IDs.
 *
 * @return array{urls:array<int, string>, post_ids:array<int, int>}
 */
function kojaqom_resolve_internal_blog_ids_from_text( string $text ): array {
	$urls     = array();
	$post_ids = array();
	if ( preg_match_all( '#https?://[^\s<>"\'\)]+#i', $text, $matches ) ) {
		foreach ( (array) $matches[0] as $u ) {
			$clean = esc_url_raw( rtrim( trim( $u ), '.,;:)»' ) );
			if ( '' === $clean || in_array( $clean, $urls, true ) ) {
				continue;
			}
			$urls[] = $clean;
			if ( function_exists( 'url_to_postid' ) ) {
				$pid = (int) url_to_postid( $clean );
				if ( $pid > 0 && 'publish' === get_post_status( $pid ) && in_array( get_post_type( $pid ), array( 'post', 'kojaqom_article' ), true ) ) {
					$post_ids[] = $pid;
				}
			}
		}
	}
	return array(
		'urls'     => $urls,
		'post_ids' => array_values( array_unique( $post_ids ) ),
	);
}

/**
 * Fetch an owner record by primary ID (request-cached).
 */
function kojaqom_get_owner_by_id( int $owner_id ): ?object {
	static $cache = array();
	if ( $owner_id <= 0 ) {
		return null;
	}
	if ( array_key_exists( $owner_id, $cache ) ) {
		return $cache[ $owner_id ];
	}
	global $wpdb;
	$t                  = kojaqom_get_tables();
	$row                = $wpdb->get_row( $wpdb->prepare( "SELECT * FROM {$t['owners']} WHERE id = %d LIMIT 1", $owner_id ) );
	$cache[ $owner_id ] = $row ?: null;
	return $cache[ $owner_id ];
}

/**
 * Determine whether a Place is blocked directly or via its linked Owner.
 */
function kojaqom_is_place_blocked( int $place_id ): bool {
	if ( $place_id <= 0 ) {
		return false;
	}
	if ( '1' === (string) get_post_meta( $place_id, '_kojaqom_is_blocked', true ) ) {
		return true;
	}
	$owner_id = (int) get_post_meta( $place_id, '_kojaqom_owner_id', true );
	if ( $owner_id > 0 ) {
		$owner = kojaqom_get_owner_by_id( $owner_id );
		if ( $owner && ! empty( $owner->is_blocked ) ) {
			return true;
		}
	}
	return false;
}

/**
 * Return all Place post IDs currently blocked (directly or through a blocked owner).
 *
 * @return array<int, int>
 */
function kojaqom_get_blocked_place_ids(): array {
	static $cached = null;
	if ( is_array( $cached ) ) {
		return $cached;
	}
	global $wpdb;
	$t = kojaqom_get_tables();

	$ids = array();
	if ( isset( $wpdb->postmeta ) ) {
		$direct = $wpdb->get_col( "SELECT post_id FROM {$wpdb->postmeta} WHERE meta_key = '_kojaqom_is_blocked' AND meta_value = '1'" );
		foreach ( (array) $direct as $pid ) {
			$ids[] = (int) $pid;
		}
		$blocked_owners = $wpdb->get_col( "SELECT id FROM {$t['owners']} WHERE is_blocked = 1" );
		if ( ! empty( $blocked_owners ) ) {
			$o_ids        = array_values( array_filter( array_map( 'absint', (array) $blocked_owners ) ) );
			if ( ! empty( $o_ids ) ) {
				$placeholders = implode( ',', array_fill( 0, count( $o_ids ), '%d' ) );
				// phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
				$by_owner = $wpdb->get_col(
					$wpdb->prepare(
						"SELECT post_id FROM {$wpdb->postmeta} WHERE meta_key = '_kojaqom_owner_id' AND CAST(meta_value AS UNSIGNED) IN ({$placeholders})",
						...$o_ids
					)
				);
				foreach ( (array) $by_owner as $pid ) {
					$ids[] = (int) $pid;
				}
			}
		}
	}

	$cached = array_values( array_unique( array_filter( $ids ) ) );
	return $cached;
}

/**
 * Return the independent public display visibility status of a Place (`public`, `temp_hidden`, or `page_blocked`).
 * Completely separate from business violation blocking (`_kojaqom_is_blocked` / `owners.is_blocked`) and never locks the owner portal.
 */
function kojaqom_get_place_visibility_status( int $place_id ): string {
	if ( $place_id <= 0 ) {
		return 'public';
	}
	$status = sanitize_key( (string) get_post_meta( $place_id, '_kojaqom_visibility_status', true ) );
	if ( ! in_array( $status, array( 'temp_hidden', 'page_blocked' ), true ) ) {
		return 'public';
	}
	if ( 'temp_hidden' === $status ) {
		$until = trim( (string) get_post_meta( $place_id, '_kojaqom_hidden_until', true ) );
		if ( '' !== $until && preg_match( '/^\d{4}-\d{2}-\d{2}$/', $until ) ) {
			$today = function_exists( 'current_time' ) ? current_time( 'Y-m-d' ) : gmdate( 'Y-m-d' );
			if ( $until < $today ) {
				return 'public';
			}
		}
	}
	return $status;
}

/**
 * Determine whether a Place is hidden from public visitors for ANY reason
 * (violation block, standalone display page block, or temporary hide).
 */
function kojaqom_is_place_publicly_unavailable( int $place_id ): bool {
	if ( $place_id <= 0 ) {
		return false;
	}
	if ( kojaqom_is_place_blocked( $place_id ) ) {
		return true;
	}
	return 'public' !== kojaqom_get_place_visibility_status( $place_id );
}

/**
 * Return all Place post IDs that must be excluded from public listings, search, maps, nearby, offers, and directories
 * (violation-blocked places/owners + display-page-blocked places + currently active temp-hidden places).
 *
 * @return array<int, int>
 */
function kojaqom_get_hidden_or_blocked_place_ids(): array {
	static $cached = null;
	if ( is_array( $cached ) ) {
		return $cached;
	}

	$ids = kojaqom_get_blocked_place_ids();
	global $wpdb;
	if ( isset( $wpdb->postmeta ) ) {
		$today = function_exists( 'current_time' ) ? current_time( 'Y-m-d' ) : gmdate( 'Y-m-d' );
		$rows  = $wpdb->get_results(
			"SELECT pm.post_id, pm.meta_value AS vis, hu.meta_value AS hidden_until
			 FROM {$wpdb->postmeta} pm
			 LEFT JOIN {$wpdb->postmeta} hu ON hu.post_id = pm.post_id AND hu.meta_key = '_kojaqom_hidden_until'
			 WHERE pm.meta_key = '_kojaqom_visibility_status' AND pm.meta_value IN ('temp_hidden', 'page_blocked')"
		);
		foreach ( (array) $rows as $row ) {
			$pid = (int) ( $row->post_id ?? 0 );
			$vis = (string) ( $row->vis ?? '' );
			if ( $pid <= 0 ) {
				continue;
			}
			if ( 'page_blocked' === $vis ) {
				$ids[] = $pid;
				continue;
			}
			if ( 'temp_hidden' === $vis ) {
				$until = trim( (string) ( $row->hidden_until ?? '' ) );
				if ( '' === $until || ! preg_match( '/^\d{4}-\d{2}-\d{2}$/', $until ) || $until >= $today ) {
					$ids[] = $pid;
				}
			}
		}
	}

	$cached = array_values( array_unique( array_filter( $ids ) ) );
	return $cached;
}

/**
 * Count publicly visible published Places in a taxonomy term (excludes blocked, page-blocked, and temp-hidden places).
 */
function kojaqom_count_visible_places_in_term( int $term_id, string $taxonomy ): int {
	static $term_counts = array();
	$cache_key          = $taxonomy . ':' . $term_id;
	if ( isset( $term_counts[ $cache_key ] ) ) {
		return $term_counts[ $cache_key ];
	}
	if ( $term_id <= 0 || '' === $taxonomy || ! class_exists( 'WP_Query' ) ) {
		return 0;
	}
	$hidden = kojaqom_get_hidden_or_blocked_place_ids();
	$args   = array(
		'post_type'              => 'kojaqom_place',
		'post_status'            => 'publish',
		'posts_per_page'         => 1,
		'fields'                 => 'ids',
		'no_found_rows'          => false,
		'update_post_meta_cache' => false,
		'update_post_term_cache' => false,
		'tax_query'              => array(
			array(
				'taxonomy'         => $taxonomy,
				'field'            => 'term_id',
				'terms'            => $term_id,
				'include_children' => true,
			),
		),
	);
	if ( ! empty( $hidden ) ) {
		$args['post__not_in'] = $hidden;
	}
	$q                         = new WP_Query( $args );
	$term_counts[ $cache_key ] = (int) $q->found_posts;
	return $term_counts[ $cache_key ];
}

/**
 * Return published, publicly available Place IDs that have linked the given blog/article ID via `_kojaqom_related_blog_ids`.
 *
 * @return array<int, int>
 */
function kojaqom_get_places_linked_to_article( int $article_id, int $limit = 6 ): array {
	if ( $article_id <= 0 ) {
		return array();
	}
	global $wpdb;
	if ( ! isset( $wpdb->postmeta, $wpdb->posts ) ) {
		return array();
	}
	$like = '%' . $wpdb->esc_like( (string) $article_id ) . '%';
	$rows = (array) $wpdb->get_results(
		$wpdb->prepare(
			"SELECT pm.post_id, pm.meta_value
			 FROM {$wpdb->postmeta} pm
			 INNER JOIN {$wpdb->posts} p ON p.ID = pm.post_id AND p.post_type = 'kojaqom_place' AND p.post_status = 'publish'
			 WHERE pm.meta_key = '_kojaqom_related_blog_ids' AND pm.meta_value LIKE %s
			 ORDER BY p.post_date DESC
			 LIMIT 60",
			$like
		)
	);
	if ( empty( $rows ) ) {
		return array();
	}
	$hidden = kojaqom_get_hidden_or_blocked_place_ids();
	$out    = array();
	foreach ( $rows as $row ) {
		$pid = (int) ( $row->post_id ?? 0 );
		if ( $pid <= 0 || in_array( $pid, $hidden, true ) ) {
			continue;
		}
		$tokens = array_values( array_unique( array_filter( array_map( 'absint', explode( ',', (string) ( $row->meta_value ?? '' ) ) ) ) ) );
		if ( in_array( $article_id, $tokens, true ) ) {
			$out[] = $pid;
			if ( count( $out ) >= max( 1, $limit ) ) {
				break;
			}
		}
	}
	return $out;
}

/**
 * Update a Place's independent display visibility (`public`, `temp_hidden`, or `page_blocked`).
 * Does NOT alter violation-block flags or lock the linked business owner's portal.
 */
function kojaqom_set_place_visibility_status( int $place_id, string $status, string $notice = '', string $hidden_until = '' ): bool {
	if ( $place_id <= 0 ) {
		return false;
	}
	$clean_status = sanitize_key( $status );
	if ( ! in_array( $clean_status, array( 'public', 'temp_hidden', 'page_blocked' ), true ) ) {
		$clean_status = 'public';
	}
	$clean_notice = mb_substr( sanitize_text_field( $notice ), 0, 240 );
	$clean_until  = preg_match( '/^\d{4}-\d{2}-\d{2}$/', trim( $hidden_until ) ) ? trim( $hidden_until ) : '';
	if ( 'temp_hidden' !== $clean_status ) {
		$clean_until = '';
	}

	update_post_meta( $place_id, '_kojaqom_visibility_status', $clean_status );
	update_post_meta( $place_id, '_kojaqom_visibility_notice', $clean_notice );
	update_post_meta( $place_id, '_kojaqom_hidden_until', $clean_until );
	update_post_meta( $place_id, '_kojaqom_visibility_updated_at', function_exists( 'current_time' ) ? current_time( 'mysql' ) : gmdate( 'Y-m-d H:i:s' ) );
	update_post_meta( $place_id, '_kojaqom_visibility_updated_by', function_exists( 'get_current_user_id' ) ? (int) get_current_user_id() : 0 );

	if ( function_exists( 'kojaqom_log_system_event' ) ) {
		kojaqom_log_system_event(
			array(
				'log_type'  => 'audit',
				'event_key' => 'place.visibility_changed',
				'status'    => 'info',
				'ref_id'    => (string) $place_id,
				'summary'   => sprintf(
					'تغییر وضعیت نمایش عمومی صفحه کسب‌وکار #%d به «%s» (مستقل از پنل مالک).',
					$place_id,
					kojaqom_label( 'place_visibility', $clean_status )
				),
				'details'   => '' !== $clean_until ? ( 'مخفی تا تاریخ: ' . $clean_until . ( '' !== $clean_notice ? ' | ' . $clean_notice : '' ) ) : $clean_notice,
			)
		);
	}

	return true;
}

/**
 * Return confidential staff-only violation metadata for a Place.
 * Defense-in-depth: strictly returns null unless the current user has `kojaqom_access_crm`.
 *
 * @return array{is_blocked:bool, note:string, blocked_at:string, blocked_by_name:string, owner_id:int}|null
 */
function kojaqom_get_place_confidential_block_info( int $place_id ): ?array {
	if ( ! function_exists( 'current_user_can' ) || ! current_user_can( 'kojaqom_access_crm' ) ) {
		return null;
	}
	if ( $place_id <= 0 ) {
		return null;
	}
	$place_blocked = ( '1' === (string) get_post_meta( $place_id, '_kojaqom_is_blocked', true ) );
	$place_note    = trim( (string) get_post_meta( $place_id, '_kojaqom_internal_violation_note', true ) );
	$blocked_at    = (string) get_post_meta( $place_id, '_kojaqom_blocked_at', true );
	$blocked_by    = absint( get_post_meta( $place_id, '_kojaqom_blocked_by', true ) );
	$owner_id      = absint( get_post_meta( $place_id, '_kojaqom_owner_id', true ) );

	$owner_blocked = false;
	if ( $owner_id > 0 ) {
		$owner = kojaqom_get_owner_by_id( $owner_id );
		if ( $owner ) {
			$owner_blocked = ! empty( $owner->is_blocked );
			if ( '' === $place_note && ! empty( $owner->internal_violation_note ) ) {
				$place_note = trim( (string) $owner->internal_violation_note );
			}
			if ( '' === $blocked_at && ! empty( $owner->blocked_at ) ) {
				$blocked_at = (string) $owner->blocked_at;
			}
			if ( 0 === $blocked_by && ! empty( $owner->blocked_by ) ) {
				$blocked_by = absint( $owner->blocked_by );
			}
		}
	}

	if ( ! $place_blocked && ! $owner_blocked ) {
		return null;
	}

	$by_name = '';
	if ( $blocked_by > 0 && function_exists( 'get_userdata' ) ) {
		$u = get_userdata( $blocked_by );
		if ( $u ) {
			$by_name = (string) ( $u->display_name ?: $u->user_login );
		}
	}

	return array(
		'is_blocked'      => true,
		'note'            => $place_note,
		'blocked_at'      => $blocked_at,
		'blocked_by_name' => $by_name,
		'owner_id'        => $owner_id,
	);
}

/**
 * Block or unblock an Owner and synchronize all linked Places atomically.
 */
function kojaqom_sync_owner_block_state( int $owner_id, bool $blocked, string $internal_note = '', string $public_notice = '', bool $keep_note_on_unblock = true ): bool {
	if ( $owner_id <= 0 ) {
		return false;
	}
	global $wpdb;
	$t          = kojaqom_get_tables();
	$now_sql    = function_exists( 'current_time' ) ? current_time( 'mysql' ) : gmdate( 'Y-m-d H:i:s' );
	$actor_id   = function_exists( 'get_current_user_id' ) ? (int) get_current_user_id() : 0;
	$clean_note = mb_substr( sanitize_textarea_field( $internal_note ), 0, 3000 );
	$clean_pub  = mb_substr( sanitize_text_field( $public_notice ), 0, 240 );

	$data = array(
		'is_blocked' => $blocked ? 1 : 0,
		'updated_at' => $now_sql,
	);
	$fmts = array( '%d', '%s' );

	if ( $blocked ) {
		$data['blocked_at']              = $now_sql;
		$data['blocked_by']              = $actor_id ?: null;
		$data['internal_violation_note'] = $clean_note;
		$data['public_block_notice']     = $clean_pub;
		$fmts                            = array_merge( $fmts, array( '%s', '%d', '%s', '%s' ) );
	} else {
		$data['public_block_notice'] = '';
		$fmts[]                      = '%s';
		if ( ! $keep_note_on_unblock ) {
			$data['internal_violation_note'] = '';
			$fmts[]                          = '%s';
		} elseif ( '' !== $clean_note ) {
			$data['internal_violation_note'] = $clean_note;
			$fmts[]                          = '%s';
		}
	}

	$wpdb->update( $t['owners'], $data, array( 'id' => $owner_id ), $fmts, array( '%d' ) );

	if ( function_exists( 'get_posts' ) ) {
		$places = get_posts(
			array(
				'post_type'      => 'kojaqom_place',
				'post_status'    => array( 'publish', 'pending', 'draft' ),
				'posts_per_page' => -1,
				'fields'         => 'ids',
				'meta_query'     => array(
					array(
						'key'   => '_kojaqom_owner_id',
						'value' => $owner_id,
					),
				),
			)
		);
		foreach ( (array) $places as $pid ) {
			update_post_meta( (int) $pid, '_kojaqom_is_blocked', $blocked ? '1' : '0' );
			if ( $blocked ) {
				update_post_meta( (int) $pid, '_kojaqom_blocked_at', $now_sql );
				update_post_meta( (int) $pid, '_kojaqom_blocked_by', $actor_id );
				if ( '' !== $clean_note ) {
					update_post_meta( (int) $pid, '_kojaqom_internal_violation_note', $clean_note );
				}
			}
		}
	}

	if ( function_exists( 'kojaqom_log_system_event' ) ) {
		kojaqom_log_system_event(
			array(
				'log_type'  => 'audit',
				'event_key' => $blocked ? 'owner.blocked' : 'owner.unblocked',
				'status'    => 'info',
				'ref_id'    => (string) $owner_id,
				'summary'   => $blocked
					? sprintf( 'مسدودسازی کسب‌وکار متخلف و قفل پنل مالک #%d (تیکت باز ماند).', $owner_id )
					: sprintf( 'رفع مسدودیت و بازگشایی پنل مالک #%d.', $owner_id ),
				'details'   => $clean_note,
			)
		);
	}

	return true;
}

/**
 * Authoritative list of citizen business violation report reasons.
 *
 * @return array<string, string>
 */
function kojaqom_get_violation_report_reasons(): array {
	return array(
		'fraud_scam'       => 'کلاهبرداری، دریافت وجه بدون ارائه خدمت یا عدم تحویل کالا',
		'false_info'       => 'اطلاعات جعلی، فریبنده یا سوءاستفاده از نام برند دیگر',
		'overcharging'     => 'گران‌فروشی یا عدم تطابق قیمت/تخفیف اعلام‌شده',
		'bad_conduct'      => 'برخورد نامناسب، تهدید یا نقض حقوق مشتری',
		'illegal_content'  => 'فعالیت غیرمجاز یا محتوای مغایر با قوانین و شئونات',
		'fake_reviews'     => 'دستکاری امتیاز، نظرات جعلی یا هرزنامه',
		'other_violation'  => 'سایر موارد تخلف',
	);
}

/**
 * Check whether an already-normalized Iranian mobile number is claimed by any other user
 * across BOTH `kojaqom_owners.phone` and `usermeta.kojaqom_mobile`.
 */
function kojaqom_is_mobile_taken_by_other( string $norm_mobile, int $exclude_wp_user_id = 0 ): bool {
	if ( '' === $norm_mobile ) {
		return false;
	}
	global $wpdb;
	if ( isset( $wpdb ) && is_object( $wpdb ) && function_exists( 'kojaqom_get_tables' ) ) {
		$t      = kojaqom_get_tables();
		$owners = $wpdb->get_results( "SELECT wp_user_id, phone FROM {$t['owners']} WHERE phone <> ''" );
		foreach ( (array) $owners as $o ) {
			$o_norm = function_exists( 'kojaqom_normalize_iran_mobile' ) ? kojaqom_normalize_iran_mobile( (string) $o->phone ) : '';
			if ( '' !== $o_norm && $o_norm === $norm_mobile ) {
				$o_uid = (int) ( $o->wp_user_id ?? 0 );
				if ( $exclude_wp_user_id <= 0 || $o_uid !== $exclude_wp_user_id ) {
					return true;
				}
			}
		}
	}

	if ( function_exists( 'get_users' ) ) {
		$existing = get_users(
			array(
				'meta_key'   => 'kojaqom_mobile',
				'meta_value' => $norm_mobile,
				'exclude'    => $exclude_wp_user_id > 0 ? array( $exclude_wp_user_id ) : array(),
				'number'     => 1,
				'fields'     => 'ID',
			)
		);
		if ( ! empty( $existing ) ) {
			return true;
		}
	}

	return false;
}

/**
 * Helper: Build a deterministic transient key for WordPress standard password login rate limiting.
 */
function kojaqom_login_fail_key( string $username ): string {
	$ip   = function_exists( 'kojaqom_get_client_ip' ) ? kojaqom_get_client_ip() : ( isset( $_SERVER['REMOTE_ADDR'] ) ? (string) $_SERVER['REMOTE_ADDR'] : 'unknown' );
	$norm = strtolower( trim( $username ) );
	return 'kq_lfail_' . md5( $ip . '|' . $norm );
}

/**
 * Rate-limit standard WordPress password logins (blocks 15 minutes after 8 consecutive failed attempts per IP+username).
 */
add_filter(
	'authenticate',
	static function ( $user, string $username, string $password ) {
		if ( '' === trim( $username ) || '' === $password ) {
			return $user;
		}
		$key   = kojaqom_login_fail_key( $username );
		$fails = (int) get_transient( $key );
		if ( $fails >= 8 ) {
			if ( class_exists( 'WP_Error' ) ) {
				return new WP_Error(
					'kojaqom_login_rate_limited',
					'تعداد تلاش‌های ناموفق ورود بیش از حد مجاز است. لطفاً ۱۵ دقیقه دیگر مجدداً تلاش کنید.'
				);
			}
		}
		return $user;
	},
	30,
	3
);

add_action(
	'wp_login_failed',
	static function ( string $username ): void {
		if ( '' === trim( $username ) ) {
			return;
		}
		$key   = kojaqom_login_fail_key( $username );
		$fails = (int) get_transient( $key ) + 1;
		set_transient( $key, $fails, 15 * MINUTE_IN_SECONDS );
		if ( 8 === $fails && function_exists( 'kojaqom_log_system_event' ) ) {
			kojaqom_log_system_event(
				array(
					'log_type'  => 'audit',
					'event_key' => 'auth.login_rate_limited',
					'status'    => 'failed',
					'recipient' => mb_substr( sanitize_text_field( $username ), 0, 120 ),
					'summary'   => 'قفل موقت ۱۵ دقیقه‌ای ورود به دلیل ۸ تلاش ناموفق متوالی.',
				)
			);
		}
	}
);

add_action(
	'wp_login',
	static function ( string $user_login ): void {
		if ( '' !== trim( $user_login ) ) {
			delete_transient( kojaqom_login_fail_key( $user_login ) );
		}
	},
	10,
	1
);

/**
 * Ensure DB tables are upgraded if version changed.
 */
add_action(
	'plugins_loaded',
	static function (): void {
		if ( get_option( 'kojaqom_core_db_version' ) !== KOJAQOM_CORE_DB_VERSION ) {
			kojaqom_core_install_tables();
		}
	}
);

/**
 * Ensure newly added required pages (e.g. `user_tickets`) are provisioned on existing sites after update.
 */
add_action(
	'init',
	static function (): void {
		$saved_ids = get_option( 'kojaqom_page_ids', array() );
		if ( ! is_array( $saved_ids ) || empty( $saved_ids['user_tickets'] ) ) {
			kojaqom_core_create_required_pages();
		}
	},
	25
);
