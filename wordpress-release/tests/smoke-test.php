<?php
/**
 * KojaQom PHP Runtime Smoke Test (WordPress API Harness).
 *
 * Boots the entire `kojaqom-core` plugin and `kojaqom/functions.php` under PHP 8.2+
 * with strict error reporting (`E_ALL`), triggers `kojaqom_core_activate()`,
 * `init`, `rest_api_init`, and `admin_menu`, and asserts every CPT, Taxonomy,
 * Role, SQL Table, Shortcode, Auto-Page, and REST endpoint registers cleanly.
 */

declare(strict_types=1);

error_reporting( E_ALL );
set_error_handler(
	static function ( int $errno, string $errstr, string $errfile, int $errline ): bool {
		fwrite( STDERR, "PHP Error [{$errno}] {$errstr} in {$errfile}:{$errline}\n" );
		exit( 1 );
	}
);

define( 'ABSPATH', __DIR__ . '/wp-stub/' );
define( 'MINUTE_IN_SECONDS', 60 );
define( 'HOUR_IN_SECONDS', 3600 );
define( 'DAY_IN_SECONDS', 86400 );

// Minimal WordPress runtime harness state.
$GLOBALS['__wp'] = array(
	'actions'    => array(),
	'cpts'       => array(),
	'taxonomies' => array(),
	'shortcodes' => array(),
	'roles'      => array(),
	'rest'       => array(),
	'menus'      => array(),
	'options'    => array(),
	'pages'      => array(),
	'db_sql'     => '',
);

class WP_Role {
	public array $caps = array();
	public function add_cap( string $cap ): void { $this->caps[ $cap ] = true; }
}
class WP_REST_Server {
	public const READABLE  = 'GET';
	public const CREATABLE = 'POST';
}
class WP_Post { public int $ID = 1; }
class WP_Term { public int $term_id = 1; public string $name = ''; public string $slug = ''; public string $description = ''; }
class WP_Query {}
class WP_User { public int $ID = 1; public array $roles = array( 'administrator' ); public string $display_name = 'Admin'; public string $user_email = 'admin@kojaqom.ir'; }
class WP_REST_Request { public function get_param( string $k ) { return null; } }
class WP_REST_Response { public function __construct( public $data = null, public int $status = 200 ) {} }

class WPDB_Stub {
	public string $prefix = 'wp_';
	public string $posts  = 'wp_posts';
	public int $insert_id = 1;
	public function get_charset_collate(): string { return 'DEFAULT CHARSET=utf8mb4'; }
	public function prepare( string $q, ...$args ): string { return $q; }
	public function get_var( string $q ) { return 0; }
	public function get_row( string $q ) { return null; }
	public function get_results( string $q ): array { return array(); }
	public function get_col( string $q ): array { return array(); }
	public function insert( string $t, array $d, array $f = array() ): int { return 1; }
	public function update( string $t, array $d, array $w, array $f = array(), array $wf = array() ): int { return 1; }
	public function query( string $q ): int { return 1; }
}
$wpdb = new WPDB_Stub();

// Stub upgrade.php for dbDelta.
if ( ! is_dir( ABSPATH . 'wp-admin/includes' ) ) {
	mkdir( ABSPATH . 'wp-admin/includes', 0755, true );
}
file_put_contents(
	ABSPATH . 'wp-admin/includes/upgrade.php',
	"<?php function dbDelta( \$sql ) { \$GLOBALS['__wp']['db_sql'] .= (string) \$sql; return array(); }\n"
);

function plugin_dir_path( string $f ): string { return dirname( $f ) . '/'; }
function plugin_dir_url( string $f ): string { return 'https://kojaqom.ir/wp-content/plugins/kojaqom-core/'; }
function register_activation_hook( string $f, $cb ): void {}
function register_deactivation_hook( string $f, $cb ): void {}
function add_action( string $hook, $cb, int $p = 10, int $a = 1 ): void { $GLOBALS['__wp']['actions'][ $hook ][] = $cb; }
function do_action( string $hook, ...$args ): void {
	foreach ( $GLOBALS['__wp']['actions'][ $hook ] ?? array() as $cb ) {
		$cb( ...$args );
	}
}
function add_shortcode( string $tag, $cb ): void { $GLOBALS['__wp']['shortcodes'][ $tag ] = $cb; }
function register_post_type( string $pt, array $args ): void { $GLOBALS['__wp']['cpts'][ $pt ] = $args; }
function register_taxonomy( string $tx, $obj, array $args ): void { $GLOBALS['__wp']['taxonomies'][ $tx ] = $args; }
function register_rest_route( string $ns, string $route, array $args ): void { $GLOBALS['__wp']['rest'][ $ns . $route ] = $args; }
function get_role( string $r ) { return new WP_Role(); }
function remove_role( string $r ): void {}
function add_role( string $r, string $label, array $caps ): void { $GLOBALS['__wp']['roles'][ $r ] = $caps; }
function get_option( string $k, $def = false ) { return $GLOBALS['__wp']['options'][ $k ] ?? $def; }
function update_option( string $k, $v ): bool { $GLOBALS['__wp']['options'][ $k ] = $v; return true; }
function wp_parse_args( $args, array $defaults = array() ): array { return array_merge( $defaults, is_array( $args ) ? $args : array() ); }
function get_post_status( int $id ) { return false; }
function get_page_by_path( string $slug, $out = 'OBJECT', $pt = 'page' ) { return null; }
function wp_insert_post( array $p ): int { $id = count( $GLOBALS['__wp']['pages'] ) + 1; $GLOBALS['__wp']['pages'][ $id ] = $p; return $id; }
function is_wp_error( $v ): bool { return false; }
function wp_next_scheduled( string $h ) { return false; }
function wp_schedule_event( int $t, string $r, string $h ): bool { return true; }
function wp_unschedule_event( int $t, string $h ): bool { return true; }
function flush_rewrite_rules(): void {}
function add_menu_page( ...$a ): void { $GLOBALS['__wp']['menus'][] = $a[3] ?? ''; }
function add_submenu_page( ...$a ): void { $GLOBALS['__wp']['menus'][] = $a[4] ?? ''; }
function add_theme_support( ...$a ): void {}
function register_nav_menus( array $m ): void {}
function sanitize_hex_color( string $c ) { return preg_match( '/^#[0-9a-fA-F]{6}$/', $c ) ? $c : ''; }
function sanitize_text_field( string $s ): string { return trim( strip_tags( $s ) ); }
function sanitize_textarea_field( string $s ): string { return trim( strip_tags( $s ) ); }
function sanitize_key( string $k ): string { return preg_replace( '/[^a-z0-9_\-]/', '', strtolower( $k ) ); }
function sanitize_file_name( string $s ): string { return preg_replace( '/[^a-zA-Z0-9._-]/', '', $s ); }
function esc_url_raw( string $u ): string { return filter_var( $u, FILTER_SANITIZE_URL ) ?: ''; }
function wp_kses_post( string $h ): string { return strip_tags( $h, '<p><strong><em><ul><ol><li><br><a>' ); }
function wp_unslash( $v ) { return $v; }
function absint( $v ): int { return abs( (int) $v ); }

// Load Plugin & Theme functions.
require_once dirname( __DIR__ ) . '/kojaqom-core/kojaqom-core.php';
require_once dirname( __DIR__ ) . '/kojaqom/functions.php';

// Execute lifecycle hooks.
kojaqom_core_activate();
do_action( 'init' );
do_action( 'rest_api_init' );
do_action( 'admin_menu' );
do_action( 'after_setup_theme' );

// Clean temp stub directory.
@unlink( ABSPATH . 'wp-admin/includes/upgrade.php' );
@rmdir( ABSPATH . 'wp-admin/includes' );
@rmdir( ABSPATH . 'wp-admin' );
@rmdir( ABSPATH );

// Test Display Pages CMS sanitization & live lookup round-trip.
$cms_sanitized = kojaqom_sanitize_pages_content(
	array(
		'appearance' => array(
			'primary_color' => '#0d9488',
			'border_radius' => 20,
		),
		'home'       => array(
			'hero_title' => 'تست عنوان هیرو قم',
		),
	)
);
update_option( 'kojaqom_pages_content', $cms_sanitized );
$cms_roundtrip_ok = ( 'تست عنوان هیرو قم' === kojaqom_ui( 'home', 'hero_title' ) )
	&& ( '#0d9488' === $cms_sanitized['appearance']['primary_color'] )
	&& ( 20 === $cms_sanitized['appearance']['border_radius'] );

// Test Persian Jalali calendar conversion (2026-03-21 => 1405/01/01).
$jalali_ok = ( '۱۴۰۵/۰۱/۰۱' === kojaqom_jdate( '2026-03-21 10:00:00' ) )
	&& ( '۱ فروردین ۱۴۰۵' === kojaqom_jdate( '2026-03-21', false, true ) );

// Test Notification engine hook dispatch (`kojaqom_notification_dispatched`).
function sanitize_email( string $e ): string { return filter_var( $e, FILTER_SANITIZE_EMAIL ) ?: ''; }
function wp_strip_all_tags( string $s ): string { return trim( strip_tags( $s ) ); }
function esc_html( string $s ): string { return htmlspecialchars( $s, ENT_QUOTES, 'UTF-8' ); }
function home_url( string $p = '/' ): string { return 'https://kojaqom.ir' . $p; }
$notif_fired = false;
add_action(
	'kojaqom_notification_dispatched',
	static function ( string $ev ) use ( &$notif_fired ): void {
		if ( 'test.event' === $ev ) {
			$notif_fired = true;
		}
	}
);
kojaqom_send_notification( 'test.event', 'owner@kojaqom.ir', 'تست اعلان', 'متن تست' );

$label_ok = ( 'موفق' === kojaqom_label( 'payment_status', 'paid' ) )
	&& ( 'منقضی‌شده' === kojaqom_label( 'payment_status', 'expired' ) )
	&& ( 'فعال' === kojaqom_label( 'campaign_status', 'active' ) )
	&& ( 'زیبال' === kojaqom_label( 'gateway', 'zibal' ) )
	&& ( 'زرین‌پال' === kojaqom_label( 'gateway', 'zarinpal' ) )
	&& ( 'درخواست ثبت مالکیت' === kojaqom_label( 'ticket_category', 'claim_ownership' ) )
	&& ( 'موفق' === kojaqom_label( 'log_status', 'ok' ) )
	&& ( 'پیش‌رو' === kojaqom_label( 'event_status', 'upcoming' ) )
	&& ( 'در حال انجام' === kojaqom_label( 'task_status', 'in_progress' ) )
	&& ( '' !== kojaqom_ui( 'explore', 'type_business' ) );

// Test Zibal & ZarinPal gateway availability and Iranian mobile normalization for Melipayamak/Kavenegar.
update_option(
	'kojaqom_site_settings',
	array(
		'zarinpal_enabled'     => 1,
		'zarinpal_merchant_id' => kojaqom_encrypt_secret( 'test-zp-merchant' ),
		'zibal_enabled'        => 1,
		'zibal_sandbox'        => 1,
		'trusted_proxy_headers' => 0,
	)
);
$avail_gws = kojaqom_get_available_payment_gateways();
$gw_ok     = isset( $avail_gws['zarinpal'], $avail_gws['zibal'] );
$sms_pattern_cfg = array(
	'kavenegar_template'          => 'kq-default',
	'kavenegar_template_otp'      => 'kq-otp',
	'melipayamak_body_id'         => '100001',
	'melipayamak_body_id_payment' => '200002',
);
$sms_ok          = ( '09123456789' === kojaqom_normalize_iran_mobile( '+98 ۹۱۲-۳۴۵-۶۷۸۹' ) )
	&& ( '' === kojaqom_normalize_iran_mobile( '12345' ) )
	&& ( 'kq-otp' === kojaqom_resolve_sms_pattern( 'kavenegar', 'auth.otp', $sms_pattern_cfg ) )
	&& ( 'kq-default' === kojaqom_resolve_sms_pattern( 'kavenegar', 'ticket.owner_reply', $sms_pattern_cfg ) )
	&& ( '200002' === kojaqom_resolve_sms_pattern( 'melipayamak', 'payment.verified', $sms_pattern_cfg ) )
	&& ( '100001' === kojaqom_resolve_sms_pattern( 'melipayamak', 'auth.otp', $sms_pattern_cfg ) );
$sms_ready_off = ! kojaqom_is_sms_ready();
update_option(
	'kojaqom_site_settings',
	array(
		'sms_provider'      => 'kavenegar',
		'kavenegar_api_key' => kojaqom_encrypt_secret( 'test-kv-key-123' ),
	)
);
$sms_ready_on  = kojaqom_is_sms_ready();
$sms_ready_ok  = $sms_ready_off && $sms_ready_on;
$turnstile_ok  = true === kojaqom_verify_turnstile_token( '' );
$rbac_ok   = count( kojaqom_get_editable_capabilities() ) >= 17;

// Test AES-256-GCM secret encryption round-trip & legacy plaintext compatibility.
$enc_sample = kojaqom_encrypt_secret( 'sk-kojaqom-secret-123' );
$enc_ok     = ( 'sk-kojaqom-secret-123' === kojaqom_decrypt_secret( $enc_sample ) )
	&& ( 'legacy-plain-value' === kojaqom_decrypt_secret( 'legacy-plain-value' ) )
	&& ( '' === kojaqom_decrypt_secret( '' ) );

// Test client IP resolver: ignores spoofed proxy headers unless trusted_proxy_headers is enabled.
$_SERVER['REMOTE_ADDR']          = '198.51.100.10';
$_SERVER['HTTP_X_FORWARDED_FOR'] = '203.0.113.55';
$ip_default                      = kojaqom_get_client_ip();
update_option( 'kojaqom_site_settings', array( 'trusted_proxy_headers' => 1 ) );
$ip_trusted                      = kojaqom_get_client_ip();
$ip_ok                           = ( '198.51.100.10' === $ip_default ) && ( '203.0.113.55' === $ip_trusted );

// Test signed payment callback HMAC integrity & tamper rejection.
$cb_token     = kojaqom_generate_payment_cb_token();
$sig_valid    = kojaqom_sign_payment_callback( 7, 42, 'vip', 450000, $cb_token );
$sig_tampered = kojaqom_sign_payment_callback( 7, 42, 'vip', 1000, $cb_token );
$sig_ok       = ( strlen( $cb_token ) >= 16 )
	&& ( 64 === strlen( $sig_valid ) )
	&& hash_equals( $sig_valid, kojaqom_sign_payment_callback( 7, 42, 'vip', 450000, $cb_token ) )
	&& ! hash_equals( $sig_valid, $sig_tampered );

// Assertions.
$checks = array(
	'CPTs (3)'              => array( count( $GLOBALS['__wp']['cpts'] ), 3 ),
	'Taxonomies (3)'        => array( count( $GLOBALS['__wp']['taxonomies'] ), 3 ),
	'Roles (5)'             => array( count( $GLOBALS['__wp']['roles'] ), 5 ),
	'Shortcodes (12)'       => array( count( $GLOBALS['__wp']['shortcodes'] ), 12 ),
	'Auto-Pages (12)'       => array( count( $GLOBALS['__wp']['pages'] ), 12 ),
	'REST Routes (22)'      => array( count( $GLOBALS['__wp']['rest'] ), 22 ),
	'Admin Menus (10)'      => array( count( $GLOBALS['__wp']['menus'] ), 10 ),
	'SQL Tables (11)'       => array( substr_count( $GLOBALS['__wp']['db_sql'], 'CREATE TABLE' ), 11 ),
	'Pages CMS Tabs (14)'   => array( count( kojaqom_get_pages_editor_schema() ), 14 ),
	'Pages CMS Roundtrip'   => array( $cms_roundtrip_ok ? 1 : 0, 1 ),
	'Jalali Date Helper'    => array( $jalali_ok ? 1 : 0, 1 ),
	'Persian Labels Helper' => array( $label_ok ? 1 : 0, 1 ),
	'Gateways ZP+Zibal'     => array( $gw_ok ? 1 : 0, 1 ),
	'SMS Mobile Normalizer' => array( $sms_ok ? 1 : 0, 1 ),
	'SMS Readiness Gate'    => array( $sms_ready_ok ? 1 : 0, 1 ),
	'Turnstile Opt-In Pass' => array( $turnstile_ok ? 1 : 0, 1 ),
	'RBAC Editable Caps'    => array( $rbac_ok ? 1 : 0, 1 ),
	'Secret AES-256-GCM'    => array( $enc_ok ? 1 : 0, 1 ),
	'Client IP Resolver'    => array( $ip_ok ? 1 : 0, 1 ),
	'Payment Callback HMAC' => array( $sig_ok ? 1 : 0, 1 ),
	'Notifications Hook'    => array( $notif_fired ? 1 : 0, 1 ),
);

$failed = 0;
echo "=== KojaQom PHP Runtime Smoke Test (v2.3.0) ===\n";
foreach ( $checks as $label => $pair ) {
	$ok = $pair[0] === $pair[1];
	echo sprintf( "[%s] %-19s actual=%d expected=%d\n", $ok ? 'PASS' : 'FAIL', $label, $pair[0], $pair[1] );
	if ( ! $ok ) {
		++$failed;
	}
}

if ( $failed > 0 ) {
	fwrite( STDERR, "Smoke test failed ({$failed} assertions).\n" );
	exit( 1 );
}

echo "All runtime registration checks passed with 0 PHP errors/warnings!\n";
