<?php
/**
 * Plugin Name:       KojaQom Core | هسته و CRM کجاقم
 * Plugin URI:        https://kojaqom.ir
 * Description:       افزونه جامع هسته، پایگاه‌داده اختصاصی (۱۱ جدول SQL)، انواع پست سفارشی، نقشه هوشمند، پرتال صاحبان کسب‌وکار، درگاه پرداخت (زرین‌پال/زیبال)، سامانه پیامکی (ملی‌پیامک/کاوه‌نگار)، سطوح دسترسی و CRM یکپارچه پلتفرم گردشگری و کشف شهر قم (کجاقم).
 * Version:           2.3.0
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

define( 'KOJAQOM_CORE_VERSION', '2.3.0' );
define( 'KOJAQOM_CORE_DB_VERSION', '2.3.0' );
define( 'KOJAQOM_CORE_FILE', __FILE__ );
define( 'KOJAQOM_CORE_DIR', plugin_dir_path( __FILE__ ) );
define( 'KOJAQOM_CORE_URL', plugin_dir_url( __FILE__ ) );

// Load modular components.
require_once KOJAQOM_CORE_DIR . 'includes/jalali-date.php';
require_once KOJAQOM_CORE_DIR . 'includes/notifications.php';
require_once KOJAQOM_CORE_DIR . 'includes/db-schema.php';
require_once KOJAQOM_CORE_DIR . 'includes/roles-crm.php';
require_once KOJAQOM_CORE_DIR . 'includes/cpt-and-taxonomies.php';
require_once KOJAQOM_CORE_DIR . 'includes/metaboxes.php';
require_once KOJAQOM_CORE_DIR . 'includes/owner-reviews.php';
require_once KOJAQOM_CORE_DIR . 'includes/payments-hook.php';
require_once KOJAQOM_CORE_DIR . 'includes/pages-cms.php';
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
		'featured_plan_price'     => 950000,
		'vip_plan_price'          => 2400000,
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
			'content_edit'    => 'ویرایش محتوا / اطلاعات',
			'claim_ownership' => 'درخواست ثبت مالکیت',
			'billing'         => 'مالی و ارتقای پکیج',
			'event_request'   => 'ثبت رویداد یا جشنواره',
			'technical'       => 'پشتیبانی فنی',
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
	);

	return $maps[ $group ][ $key ] ?? $key;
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
 * Return default homepage section layout config.
 *
 * @return array<int, array<string, mixed>>
 */
function kojaqom_get_default_homepage_sections(): array {
	return array(
		array( 'key' => 'hero', 'title' => 'بخش جستجوی اصلی', 'subtitle' => 'کشف بهترین مکان‌ها، جاذبه‌ها و کسب‌وکارهای قم', 'enabled' => true, 'order' => 1, 'limit' => 1 ),
		array( 'key' => 'categories', 'title' => 'دسته‌بندی‌های محبوب', 'subtitle' => 'کاوش سریع بر اساس موضوع در سطح شهر قم', 'enabled' => true, 'order' => 2, 'limit' => 6 ),
		array( 'key' => 'featured_places', 'title' => 'مکان‌های برگزیده قم', 'subtitle' => 'منتخب تحریریه و محبوب‌ترین نقاط شهر', 'enabled' => true, 'order' => 3, 'limit' => 6 ),
		array( 'key' => 'special_offers', 'title' => 'پیشنهادها و جایگاه‌های ویژه', 'subtitle' => 'کسب‌وکارهای دارای نشان ویژه و کمپین فعال', 'enabled' => true, 'order' => 4, 'limit' => 4 ),
		array( 'key' => 'recent_places', 'title' => 'تازه‌ترین مکان‌های ثبت‌شده', 'subtitle' => 'جدیدترین کسب‌وکارها و جاذبه‌های اضافه‌شده به کجاقم', 'enabled' => true, 'order' => 5, 'limit' => 6 ),
		array( 'key' => 'events', 'title' => 'رویدادها و جشنواره‌های پیش‌رو', 'subtitle' => 'تازه‌ترین برنامه‌های فرهنگی، هنری و طبیعت‌گردی قم', 'enabled' => true, 'order' => 6, 'limit' => 3 ),
		array( 'key' => 'banner', 'title' => 'بنر ثبت کسب‌وکار و پنل اصناف', 'subtitle' => 'صفحه اختصاصی کسب‌وکار خود را در کجاقم بسازید', 'enabled' => true, 'order' => 7, 'limit' => 1 ),
		array( 'key' => 'neighborhoods', 'title' => 'محله‌های شاخص شهر قم', 'subtitle' => 'از بافت تاریخی حرم تا کافه‌های سالاریه و بلوار امین', 'enabled' => true, 'order' => 8, 'limit' => 8 ),
		array( 'key' => 'articles', 'title' => 'راهنماها و مجله شهری قم', 'subtitle' => 'مقالات کاربردی گردشگری، سوغات و معرفی محله‌ها', 'enabled' => true, 'order' => 9, 'limit' => 3 ),
		array( 'key' => 'map_teaser', 'title' => 'نقشه تعاملی هوشمند شهر قم', 'subtitle' => 'جستجوی مکان‌ها بر اساس موقعیت مکانی و فاصله', 'enabled' => true, 'order' => 10, 'limit' => 1 ),
	);
}

/**
 * Return homepage section layout config merged with saved order/visibility.
 *
 * @return array<int, array<string, mixed>>
 */
function kojaqom_get_homepage_sections(): array {
	$saved = get_option( 'kojaqom_homepage_sections', array() );
	if ( ! is_array( $saved ) || empty( $saved ) ) {
		return kojaqom_get_default_homepage_sections();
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
 * Automatically create all 12 required WordPress pages on activation if not present.
 */
function kojaqom_core_create_required_pages(): void {
	$pages = array(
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
