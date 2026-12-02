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

define( 'ABSPATH', sys_get_temp_dir() . '/kojaqom-wp-stub-' . getmypid() . '/' );
define( 'MINUTE_IN_SECONDS', 60 );
define( 'HOUR_IN_SECONDS', 3600 );
define( 'DAY_IN_SECONDS', 86400 );

// Minimal WordPress runtime harness state.
$GLOBALS['__wp'] = array(
	'actions'         => array(),
	'cpts'            => array(),
	'taxonomies'      => array(),
	'shortcodes'      => array(),
	'roles'           => array(),
	'rest'            => array(),
	'menus'           => array(),
	'options'         => array(),
	'pages'           => array(),
	'postmeta'        => array(),
	'post_types'      => array(),
	'post_statuses'   => array(),
	'post_titles'     => array(),
	'transients'      => array(),
	'users'           => array(),
	'usermeta'        => array(),
	'current_user_id' => 0,
	'queried_id'      => 0,
	'is_singular_pt'  => '',
	'db_sql'          => '',
);

class WP_Role {
	public array $caps = array();
	public function add_cap( string $cap ): void { $this->caps[ $cap ] = true; }
}
class WP_Error {
	public function __construct( public string $code = '', public string $message = '', public $data = null ) {}
	public function get_error_code(): string { return $this->code; }
	public function get_error_message(): string { return $this->message; }
}
class WP_REST_Server {
	public const READABLE  = 'GET';
	public const CREATABLE = 'POST';
}
class WP_Post { public int $ID = 1; }
class WP_Term { public int $term_id = 1; public string $name = ''; public string $slug = ''; public string $description = ''; }
class WP_Query {}
class WP_User {
	public int $ID              = 1;
	public array $roles         = array( 'administrator' );
	public string $user_login   = 'admin';
	public string $user_nicename = 'admin';
	public string $user_pass    = 'hash:AdminPass123';
	public string $display_name = 'Admin';
	public string $user_email   = 'admin@kojaqom.ir';
}
class WP_REST_Request implements ArrayAccess {
	private array $params;
	private array $headers;
	public function __construct( array $params = array(), array $headers = array() ) {
		$this->params  = $params;
		$this->headers = array_change_key_case( $headers, CASE_LOWER );
	}
	public function get_param( string $k ) { return $this->params[ $k ] ?? null; }
	public function get_header( string $k ): string { return (string) ( $this->headers[ strtolower( $k ) ] ?? '' ); }
	public function offsetExists( $offset ): bool { return isset( $this->params[ $offset ] ); }
	#[\ReturnTypeWillChange]
	public function offsetGet( $offset ) { return $this->params[ $offset ] ?? null; }
	public function offsetSet( $offset, $value ): void { $this->params[ $offset ] = $value; }
	public function offsetUnset( $offset ): void { unset( $this->params[ $offset ] ); }
}
class WP_REST_Response { public function __construct( public $data = null, public int $status = 200 ) {} }

class WPDB_Stub {
	public string $prefix   = 'wp_';
	public string $posts    = 'wp_posts';
	public string $postmeta = 'wp_postmeta';
	public string $options  = 'wp_options';
	public int $insert_id   = 1;
	public array $inserts   = array();
	public function get_charset_collate(): string { return 'DEFAULT CHARSET=utf8mb4'; }
	public function prepare( string $q, ...$args ): string { return $q; }
	public function get_var( string $q ) { return 0; }
	public function get_row( string $q ) { return null; }
	public function get_results( string $q ): array { return array(); }
	public function get_col( string $q ): array { return array(); }
	public function insert( string $t, array $d, array $f = array() ): int {
		$this->inserts[] = array( 'table' => $t, 'data' => $d );
		++$this->insert_id;
		return 1;
	}
	public array $deletes   = array();
	public function update( string $t, array $d, array $w, array $f = array(), array $wf = array() ): int { return 1; }
	public function delete( string $t, array $w, array $wf = array() ): int {
		$this->deletes[] = array( 'table' => $t, 'where' => $w );
		return 1;
	}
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
function remove_action( string $hook, $cb, int $p = 10 ): bool { return true; }
function add_filter( string $hook, $cb, int $p = 10, int $a = 1 ): void { $GLOBALS['__wp']['actions'][ $hook ][] = $cb; }
function status_header( int $code ): void {}
function __return_false(): bool { return false; }
function __return_empty_string(): string { return ''; }
function do_action( string $hook, ...$args ): void {
	foreach ( $GLOBALS['__wp']['actions'][ $hook ] ?? array() as $cb ) {
		$cb( ...$args );
	}
}
function apply_filters( string $hook, $value, ...$args ) {
	foreach ( $GLOBALS['__wp']['actions'][ $hook ] ?? array() as $cb ) {
		$value = $cb( $value, ...$args );
	}
	return $value;
}
function get_transient( string $k ) { return $GLOBALS['__wp']['transients'][ $k ] ?? false; }
function set_transient( string $k, $v, int $exp = 0 ): bool { $GLOBALS['__wp']['transients'][ $k ] = $v; return true; }
function delete_transient( string $k ): bool { unset( $GLOBALS['__wp']['transients'][ $k ] ); return true; }
function get_post_meta( int $post_id, string $key = '', bool $single = false ) {
	$val = $GLOBALS['__wp']['postmeta'][ $post_id ][ $key ] ?? '';
	return $single ? $val : ( '' === $val ? array() : array( $val ) );
}
function update_post_meta( int $post_id, string $key, $value ): bool {
	$GLOBALS['__wp']['postmeta'][ $post_id ][ $key ] = $value;
	return true;
}
function delete_post_meta( int $post_id, string $key ): bool {
	unset( $GLOBALS['__wp']['postmeta'][ $post_id ][ $key ] );
	return true;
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
function get_post_status( int $id ) { return $GLOBALS['__wp']['post_statuses'][ $id ] ?? false; }
function get_post_type( int $id ) { return $GLOBALS['__wp']['post_types'][ $id ] ?? false; }
function get_the_title( int $id = 0 ): string { return (string) ( $GLOBALS['__wp']['post_titles'][ $id ] ?? 'کسب‌وکار نمونه' ); }
function is_singular( $pt = '' ): bool { return '' === $pt ? '' !== $GLOBALS['__wp']['is_singular_pt'] : $pt === $GLOBALS['__wp']['is_singular_pt']; }
function get_queried_object_id(): int { return (int) $GLOBALS['__wp']['queried_id']; }
function current_time( string $type = 'mysql' ): string {
	if ( 'mysql' === $type ) {
		return '2026-06-01 12:00:00';
	}
	if ( 'timestamp' === $type ) {
		return (string) strtotime( '2026-06-01 12:00:00' );
	}
	return gmdate( $type, strtotime( '2026-06-01 12:00:00' ) );
}
function get_page_by_path( string $slug, $out = 'OBJECT', $pt = 'page' ) { return null; }
function wp_insert_post( array $p ): int { $id = count( $GLOBALS['__wp']['pages'] ) + 1; $GLOBALS['__wp']['pages'][ $id ] = $p; return $id; }
function is_wp_error( $v ): bool { return $v instanceof WP_Error; }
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
function sanitize_user( string $u, bool $strict = false ): string { return preg_replace( '/[^a-zA-Z0-9._-]/', '', $u ); }
function esc_url_raw( string $u, ?array $protocols = null ): string { return filter_var( $u, FILTER_SANITIZE_URL ) ?: ''; }
function wp_kses_post( string $h ): string { return strip_tags( $h, '<p><strong><em><ul><ol><li><br><a>' ); }
function wp_unslash( $v ) { return $v; }
function absint( $v ): int { return abs( (int) $v ); }
function is_email( string $e ) { return false !== filter_var( $e, FILTER_VALIDATE_EMAIL ) ? $e : false; }
function is_user_logged_in(): bool { return (int) ( $GLOBALS['__wp']['current_user_id'] ?? 0 ) > 0; }
function get_current_user_id(): int { return (int) ( $GLOBALS['__wp']['current_user_id'] ?? 0 ); }
function wp_set_current_user( int $uid ): void { $GLOBALS['__wp']['current_user_id'] = $uid; }
function wp_set_auth_cookie( int $uid, bool $remember = false ): void {}
function current_user_can( string $cap ): bool { return false; }
function wp_hash_password( string $pw ): string { return 'hash:' . $pw; }
function wp_check_password( string $pw, string $hash, int $uid = 0 ): bool { return hash_equals( $hash, 'hash:' . $pw ); }
function wp_generate_password( int $len = 12, bool $sp = true, bool $esp = false ): string { return substr( bin2hex( random_bytes( max( 4, $len ) ) ), 0, $len ); }
function email_exists( string $email ) {
	foreach ( $GLOBALS['__wp']['users'] as $u ) {
		if ( strtolower( $u->user_email ) === strtolower( $email ) ) {
			return $u->ID;
		}
	}
	return false;
}
function username_exists( string $login ) {
	foreach ( $GLOBALS['__wp']['users'] as $u ) {
		if ( strtolower( $u->user_login ) === strtolower( $login ) ) {
			return $u->ID;
		}
	}
	return false;
}
function wp_create_user( string $login, string $pw, string $email ): int {
	$id              = count( $GLOBALS['__wp']['users'] ) + 100;
	$u               = new WP_User();
	$u->ID           = $id;
	$u->user_login   = $login;
	$u->user_pass    = wp_hash_password( $pw );
	$u->user_email   = $email;
	$u->display_name = $login;
	$u->roles        = array( 'subscriber' );
	$GLOBALS['__wp']['users'][ $id ] = $u;
	return $id;
}
function wp_update_user( array $args ) {
	$id = (int) ( $args['ID'] ?? 0 );
	if ( ! isset( $GLOBALS['__wp']['users'][ $id ] ) ) {
		return new WP_Error( 'not_found', 'User not found' );
	}
	$u = $GLOBALS['__wp']['users'][ $id ];
	if ( isset( $args['display_name'] ) ) { $u->display_name = (string) $args['display_name']; }
	if ( isset( $args['role'] ) ) { $u->roles = array( (string) $args['role'] ); }
	if ( isset( $args['user_pass'] ) ) { $u->user_pass = wp_hash_password( (string) $args['user_pass'] ); }
	return $id;
}
function get_userdata( int $uid ) { return $GLOBALS['__wp']['users'][ $uid ] ?? false; }
function update_user_meta( int $uid, string $k, $v ): bool { $GLOBALS['__wp']['usermeta'][ $uid ][ $k ] = $v; return true; }
function get_user_meta( int $uid, string $k = '', bool $single = false ) {
	$v = $GLOBALS['__wp']['usermeta'][ $uid ][ $k ] ?? '';
	return $single ? $v : ( '' === $v ? array() : array( $v ) );
}
function get_users( array $args = array() ): array {
	$mk      = (string) ( $args['meta_key'] ?? '' );
	$mv      = (string) ( $args['meta_value'] ?? '' );
	$exclude = array_map( 'intval', (array) ( $args['exclude'] ?? array() ) );
	$out     = array();
	foreach ( $GLOBALS['__wp']['usermeta'] as $uid => $meta ) {
		if ( in_array( (int) $uid, $exclude, true ) ) {
			continue;
		}
		if ( '' !== $mk && (string) ( $meta[ $mk ] ?? '' ) === $mv ) {
			$out[] = (int) $uid;
		}
	}
	return $out;
}
function wp_validate_redirect( string $location, string $fallback = '' ): string { return '' !== $location ? $location : $fallback; }
function wp_authenticate( string $username, string $password ) {
	foreach ( $GLOBALS['__wp']['users'] as $u ) {
		if ( ( strtolower( $u->user_login ) === strtolower( $username ) || strtolower( $u->user_email ) === strtolower( $username ) )
			&& wp_check_password( $password, $u->user_pass, $u->ID ) ) {
			return $u;
		}
	}
	return new WP_Error( 'invalid_credentials', 'Invalid username or password' );
}
function admin_url( string $p = '' ): string { return 'https://kojaqom.ir/wp-admin/' . ltrim( $p, '/' ); }
function wp_mail( $to, string $subject, string $message, $headers = '' ): bool { return true; }
function get_permalink( $post = 0 ): string { return 'https://kojaqom.ir/?p=' . ( is_object( $post ) ? (int) $post->ID : (int) $post ); }
function add_query_arg( $k, $v = '', string $url = '' ): string { return $url . ( false === strpos( $url, '?' ) ? '?' : '&' ) . rawurlencode( (string) $k ) . '=' . rawurlencode( (string) $v ); }
function esc_attr( string $s ): string { return htmlspecialchars( $s, ENT_QUOTES, 'UTF-8' ); }
function esc_url( string $u ): string { return filter_var( $u, FILTER_SANITIZE_URL ) ?: ''; }
function wp_login_form( array $args = array() ): void { echo '<form class="loginform"><button>' . esc_html( (string) ( $args['label_log_in'] ?? 'ورود' ) ) . '</button></form>'; }
function wp_lostpassword_url( string $redirect = '' ): string { return 'https://kojaqom.ir/wp-login.php?action=lostpassword'; }
function wp_registration_url(): string { return 'https://kojaqom.ir/wp-login.php?action=register'; }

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
	&& ( 'کسب‌وکار آنلاین قم' === kojaqom_label( 'place_type', 'online_business' ) )
	&& ( 'ارسال به قم و سراسر کشور' === kojaqom_label( 'delivery_scope', 'qom_and_iran' ) )
	&& ( 'برگزیده کسب‌وکارهای آنلاین' === kojaqom_label( 'campaign_slot', 'online_featured' ) )
	&& ( 'جایگاه ویژه آنلاین (VIP)' === kojaqom_label( 'campaign_slot', 'online_vip' ) )
	&& ( 'فعال' === kojaqom_label( 'offer_status', 'active' ) )
	&& ( 'حضوری و آنلاین' === kojaqom_label( 'offer_scope', 'both' ) )
	&& ( 'کسب‌وکارهای آنلاین قم' === kojaqom_label( 'collection_scope', 'online' ) )
	&& ( 'درخواست اتصال مطالب وبلاگ به صفحه کسب‌وکار' === kojaqom_label( 'ticket_category', 'blog_link_request' ) )
	&& ( 'درخواست رفع مسدودیت و بررسی تخلف' === kojaqom_label( 'ticket_category', 'unblock_appeal' ) )
	&& ( '' !== kojaqom_ui( 'explore', 'type_business' ) )
	&& ( '' !== kojaqom_ui( 'explore', 'type_online' ) );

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

// Test online business separate plan defaults & portal mode helpers.
$site_defs  = kojaqom_get_site_settings();
$online_ok  = ( (int) ( $site_defs['online_featured_plan_price'] ?? 0 ) > 0 )
	&& ( (int) ( $site_defs['online_vip_plan_price'] ?? 0 ) > 0 )
	&& ( (int) $site_defs['online_featured_plan_price'] !== (int) $site_defs['featured_plan_price'] )
	&& ( (int) $site_defs['online_vip_plan_price'] !== (int) $site_defs['vip_plan_price'] )
	&& function_exists( 'kojaqom_is_online_place' )
	&& function_exists( 'kojaqom_get_place_plan_price' )
	&& function_exists( 'kojaqom_get_owner_business_mode' );

// Test Dynamic Plan Entitlements Matrix sanitization & Blue/Gold Ticks helpers.
$ent_def = kojaqom_get_plan_entitlements();
$ent_san = kojaqom_sanitize_plan_entitlements(
	array(
		'physical_featured' => array(
			'duration_days'          => 60,
			'max_gallery'            => 12,
			'max_branches'           => 5,
			'max_offers'             => 4,
			'can_reply_reviews'      => 1,
			'can_urgent_ticket'      => 1,
			'has_gold_tick'          => 1,
			'has_blue_tick_included' => 1,
		),
		'online_vip'        => array(
			'duration_days' => 999,
			'max_branches'  => 9,
			'has_gold_tick' => 1,
		),
	)
);
$ent_ok  = ( 6 === count( $ent_def ) )
	&& ( 1 === (int) $ent_def['physical_vip']['has_gold_tick'] )
	&& ( 1 === (int) $ent_def['online_vip']['has_gold_tick'] )
	&& ( 0 === (int) $ent_def['physical_free']['has_gold_tick'] )
	&& ( 60 === (int) $ent_san['physical_featured']['duration_days'] )
	&& ( 1 === (int) $ent_san['physical_featured']['has_gold_tick'] )
	&& ( 1 === (int) $ent_san['physical_featured']['has_blue_tick_included'] )
	&& ( 365 === (int) $ent_san['online_vip']['duration_days'] )
	&& ( 0 === (int) $ent_san['online_vip']['max_branches'] )
	&& function_exists( 'kojaqom_get_place_ticks' )
	&& function_exists( 'kojaqom_render_place_ticks_html' )
	&& function_exists( 'kojaqom_get_active_offers_for_place' );

// Test Real Views Analytics, Blog Link Resolver, and Offline Qom Province Map Engine & Security.
$bot_ok = true;
$_SERVER['HTTP_USER_AGENT'] = 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)';
$bot_ok = $bot_ok && kojaqom_is_bot_request();
$_SERVER['HTTP_USER_AGENT'] = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36';
$bot_ok = $bot_ok && ! kojaqom_is_bot_request();
$analytics_blog_ok = $bot_ok
	&& ( false !== strpos( $GLOBALS['__wp']['db_sql'], 'kojaqom_place_daily_stats' ) )
	&& function_exists( 'kojaqom_record_place_metric' )
	&& function_exists( 'kojaqom_get_owner_views_analytics' )
	&& function_exists( 'kojaqom_get_related_blog_posts' )
	&& function_exists( 'kojaqom_resolve_internal_blog_ids_from_text' );

$map_san = kojaqom_sanitize_map_settings(
	array(
		'engine'          => 'native_offline',
		'source'          => 'offline_local',
		'region_preset'   => 'qom_region',
		'custom_tile_url' => 'http://127.0.0.1/{z}/{x}/{y}.png',
		'min_zoom'        => 8,
		'max_zoom'        => 15,
		'default_zoom'    => 13,
	)
);
$qom_tile = kojaqom_latlng_to_tile_xy( 34.6416, 50.8789, 12 );
$qom_est  = kojaqom_enumerate_preset_tiles( 'qom_province', 9, 11, true );
$png_sig  = "\x89PNG\r\n\x1a\n" . str_repeat( "\x00", 32 );
$offline_map_ok = ( 'native_offline' === $map_san['engine'] )
	&& ( 'offline_local' === $map_san['source'] )
	&& ( 'qom_region' === $map_san['region_preset'] )
	&& ( '' === $map_san['custom_tile_url'] )
	&& kojaqom_is_safe_tile_template_url( 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', false )
	&& ! kojaqom_is_safe_tile_template_url( 'http://tile.openstreetmap.org/{z}/{x}/{y}.png', false )
	&& ! kojaqom_is_safe_tile_template_url( 'https://localhost/{z}/{x}/{y}.png', false )
	&& ! kojaqom_is_safe_tile_template_url( 'https://192.168.1.10/{z}/{x}/{y}.png', false )
	&& ( $qom_tile['x'] > 2000 && $qom_tile['y'] > 1000 )
	&& ( (int) ( $qom_est['total_tiles'] ?? 0 ) > 0 )
	&& kojaqom_is_valid_tile_image_bytes( $png_sig )
	&& ! kojaqom_is_valid_tile_image_bytes( '<?php echo 1; ?>' )
	&& function_exists( 'kojaqom_get_frontend_map_config' )
	&& function_exists( 'kojaqom_extract_offline_map_zip' );

// Test Violation Block, Locked Portal (Open Tickets), Confidential Staff Note Boundary & Header Cleanup.
$active_owner_stub   = (object) array( 'id' => 10, 'portal_enabled' => 1, 'is_blocked' => 0 );
$blocked_owner_stub  = (object) array( 'id' => 11, 'portal_enabled' => 1, 'is_blocked' => 1, 'internal_violation_note' => 'گزارش محرمانه تخلف' );
$disabled_owner_stub = (object) array( 'id' => 12, 'portal_enabled' => 0, 'is_blocked' => 0 );
$header_src          = (string) file_get_contents( dirname( __DIR__ ) . '/kojaqom/header.php' );
$block_and_ux_ok     = ( false !== strpos( $GLOBALS['__wp']['db_sql'], 'internal_violation_note' ) )
	&& ( false !== strpos( $GLOBALS['__wp']['db_sql'], 'is_blocked' ) )
	&& kojaqom_is_owner_portal_active( $active_owner_stub )
	&& ! kojaqom_is_owner_blocked( $active_owner_stub )
	&& kojaqom_can_owner_use_tickets( $active_owner_stub )
	&& ! kojaqom_is_owner_portal_active( $blocked_owner_stub )
	&& kojaqom_is_owner_blocked( $blocked_owner_stub )
	&& kojaqom_can_owner_use_tickets( $blocked_owner_stub )
	&& ! kojaqom_is_owner_portal_active( $disabled_owner_stub )
	&& ! kojaqom_can_owner_use_tickets( $disabled_owner_stub )
	&& ( null === kojaqom_get_place_confidential_block_info( 1 ) )
	&& function_exists( 'kojaqom_sync_owner_block_state' )
	&& function_exists( 'kojaqom_is_place_blocked' )
	&& function_exists( 'kojaqom_get_blocked_place_ids' )
	&& ( false === strpos( $header_src, 'btn_submit' ) )
	&& ( false === strpos( $header_src, 'submit-place' ) );

// Test Citizen Business Violation Report Button, Login Gate & Authenticated Ticket API.
$single_place_src   = (string) file_get_contents( dirname( __DIR__ ) . '/kojaqom/single-kojaqom_place.php' );
$viol_reasons       = function_exists( 'kojaqom_get_violation_report_reasons' ) ? kojaqom_get_violation_report_reasons() : array();
$guest_ticket_html  = function_exists( 'kojaqom_shortcode_user_tickets' ) ? kojaqom_shortcode_user_tickets() : '';
$unauth_create_resp = function_exists( 'kojaqom_rest_user_create_ticket' ) ? kojaqom_rest_user_create_ticket( new WP_REST_Request( array( 'place_id' => 1, 'body' => 'تست گزارش تخلف کاربر' ) ) ) : null;
$unauth_reply_resp  = function_exists( 'kojaqom_rest_user_reply_ticket' ) ? kojaqom_rest_user_reply_ticket( new WP_REST_Request( array( 'id' => 1, 'body' => 'پاسخ تست' ) ) ) : null;
$user_viol_ok       = ( false !== strpos( $GLOBALS['__wp']['db_sql'], 'reporter_user_id' ) )
	&& ( 'گزارش تخلف کسب‌وکار (کاربر عادی)' === kojaqom_label( 'ticket_category', 'violation_report' ) )
	&& ( 'تیکت پشتیبانی کاربر' === kojaqom_label( 'ticket_category', 'user_support' ) )
	&& ( count( $viol_reasons ) >= 5 && isset( $viol_reasons['fraud_scam'] ) )
	&& ( false !== strpos( $single_place_src, 'data-kq-report-violation-btn' ) )
	&& ( false !== strpos( $single_place_src, 'report_place' ) )
	&& ( false !== strpos( $guest_ticket_html, 'ورود و ادامه به صفحه تیکت' ) )
	&& ( $unauth_create_resp instanceof WP_REST_Response && 401 === $unauth_create_resp->status )
	&& ( $unauth_reply_resp instanceof WP_REST_Response && 401 === $unauth_reply_resp->status );

// Test Standalone Public Display Visibility (page_blocked & temp_hidden independent of violation block / portal lock).
$metaboxes_src = (string) file_get_contents( dirname( __DIR__ ) . '/kojaqom-core/includes/metaboxes.php' );
$vis_set_pb    = kojaqom_set_place_visibility_status( 501, 'page_blocked', 'توقف نمایش صفحه عمومی برای بررسی' );
$vis_pb_ok     = $vis_set_pb
	&& ( 'page_blocked' === kojaqom_get_place_visibility_status( 501 ) )
	&& kojaqom_is_place_publicly_unavailable( 501 )
	&& ! kojaqom_is_place_blocked( 501 );
$vis_set_th    = kojaqom_set_place_visibility_status( 502, 'temp_hidden', 'تعطیلی موقت', '2099-12-31' );
$vis_th_ok     = $vis_set_th
	&& ( 'temp_hidden' === kojaqom_get_place_visibility_status( 502 ) )
	&& kojaqom_is_place_publicly_unavailable( 502 )
	&& ! kojaqom_is_place_blocked( 502 );
$vis_set_exp   = kojaqom_set_place_visibility_status( 503, 'temp_hidden', 'مخفی منقضی', '2020-01-01' );
$vis_exp_ok    = $vis_set_exp
	&& ( 'public' === kojaqom_get_place_visibility_status( 503 ) )
	&& ! kojaqom_is_place_publicly_unavailable( 503 );
kojaqom_set_place_visibility_status( 501, 'invalid_status_xyz' );
$vis_allow_ok  = ( 'public' === kojaqom_get_place_visibility_status( 501 ) )
	&& ! kojaqom_is_place_publicly_unavailable( 501 );
$display_vis_ok = $vis_pb_ok && $vis_th_ok && $vis_exp_ok && $vis_allow_ok
	&& ( 'عمومی و فعال' === kojaqom_label( 'place_visibility', 'public' ) )
	&& ( 'مخفی موقت از نمایش عمومی' === kojaqom_label( 'place_visibility', 'temp_hidden' ) )
	&& ( 'صفحه نمایشی مسدود' === kojaqom_label( 'place_visibility', 'page_blocked' ) )
	&& function_exists( 'kojaqom_get_hidden_or_blocked_place_ids' )
	&& ( false !== strpos( $single_place_src, "'page_blocked'" ) )
	&& ( false !== strpos( $single_place_src, '_kojaqom_hidden_until' ) )
	&& ( false !== strpos( $single_place_src, 'kojaqom_get_place_visibility_status' ) )
	&& ( false !== strpos( $metaboxes_src, 'kojaqom_visibility_status' ) )
	&& ( false !== strpos( $metaboxes_src, 'kojaqom_hidden_until' ) );

// Test v2.8.0 Security & Consistency Audit Fixes (PoC Verification).
$GLOBALS['__wp']['post_types'][502]    = 'kojaqom_place';
$GLOBALS['__wp']['post_statuses'][502] = 'publish';
$GLOBALS['__wp']['post_titles'][502]   = 'کسب‌وکار مخفی موقت';
$GLOBALS['__wp']['post_types'][504]    = 'kojaqom_place';
$GLOBALS['__wp']['post_statuses'][504] = 'publish';
$GLOBALS['__wp']['post_titles'][504]   = 'کافه نمونه صفاییه';

// 1) Guest correction report isolation (`owner_id = 0`, `sender_role = 'user'`).
$wpdb->inserts      = array();
$guest_report_resp  = kojaqom_rest_create_report(
	new WP_REST_Request(
		array(
			'place_id' => 504,
			'reason'   => 'تلفن اشتباه',
			'details'  => 'شماره تماس جدید ثبت شده در تابلو مغازه متفاوت است.',
			'reporter' => 'مهمان تست',
		)
	)
);
$ticket_insert_row  = null;
$msg_insert_row     = null;
foreach ( $wpdb->inserts as $ins ) {
	if ( false !== strpos( $ins['table'], 'tickets' ) && false === strpos( $ins['table'], 'messages' ) ) {
		$ticket_insert_row = $ins['data'];
	}
	if ( false !== strpos( $ins['table'], 'ticket_messages' ) ) {
		$msg_insert_row = $ins['data'];
	}
}
$guest_report_iso_ok = ( $guest_report_resp instanceof WP_REST_Response && 201 === $guest_report_resp->status )
	&& is_array( $ticket_insert_row ) && ( 0 === (int) ( $ticket_insert_row['owner_id'] ?? -1 ) )
	&& is_array( $msg_insert_row ) && ( 'user' === (string) ( $msg_insert_row['sender_role'] ?? '' ) );

// 2) Unavailable place guards across REST (track, report, claim), Reviews (`comments_open`), and SEO (`wp_robots` + Rank Math).
$unavail_track_resp  = kojaqom_rest_track_place_event( new WP_REST_Request( array( 'id' => 502, 'metric' => 'view' ) ) );
$unavail_report_resp = kojaqom_rest_create_report( new WP_REST_Request( array( 'place_id' => 502, 'details' => 'گزارش روی مکان مخفی' ) ) );
$unavail_claim_resp  = kojaqom_rest_create_claim_request( new WP_REST_Request( array( 'place_id' => 502, 'name' => 'تست', 'phone' => '09121112233' ) ) );
$comments_closed_ok  = ( false === apply_filters( 'comments_open', true, 502 ) )
	&& ( true === apply_filters( 'comments_open', true, 504 ) );
$GLOBALS['__wp']['is_singular_pt'] = 'kojaqom_place';
$GLOBALS['__wp']['queried_id']     = 502;
$wp_robots_res                     = apply_filters( 'wp_robots', array() );
$rm_robots_res                     = apply_filters( 'rank_math/frontend/robots', array( 'index' => 'index', 'follow' => 'follow' ) );
$GLOBALS['__wp']['is_singular_pt'] = '';
$GLOBALS['__wp']['queried_id']     = 0;
$unavail_guards_ok                 = ( $unavail_track_resp instanceof WP_REST_Response && 403 === $unavail_track_resp->status )
	&& ( $unavail_report_resp instanceof WP_REST_Response && 403 === $unavail_report_resp->status )
	&& ( $unavail_claim_resp instanceof WP_REST_Response && 403 === $unavail_claim_resp->status )
	&& $comments_closed_ok
	&& ! empty( $wp_robots_res['noindex'] ) && ! empty( $wp_robots_res['nofollow'] )
	&& ( 'noindex' === ( $rm_robots_res['index'] ?? '' ) ) && ( 'nofollow' === ( $rm_robots_res['follow'] ?? '' ) );

// 3) WordPress password login brute-force rate limiter (8 fails -> 15 min lockout, cleared on wp_login).
for ( $i = 0; $i < 8; ++$i ) {
	do_action( 'wp_login_failed', 'qom_victim' );
}
$auth_blocked = apply_filters( 'authenticate', null, 'qom_victim', 'wrong-pass' );
do_action( 'wp_login', 'qom_victim' );
$auth_cleared = apply_filters( 'authenticate', null, 'qom_victim', 'good-pass' );
$login_rl_ok  = ( $auth_blocked instanceof WP_Error && 'kojaqom_login_rate_limited' === $auth_blocked->get_error_code() )
	&& ( null === $auth_cleared );

// 4) Native Registration, Profile/Password Update & Cross-Table Mobile Uniqueness.
$reg_short_pw = kojaqom_rest_auth_register(
	new WP_REST_Request(
		array(
			'name'     => 'علی قمی',
			'email'    => 'ali@qomtest.ir',
			'password' => '12345',
		)
	)
);
$reg_ok_resp  = kojaqom_rest_auth_register(
	new WP_REST_Request(
		array(
			'name'     => 'علی قمی',
			'email'    => 'ali@qomtest.ir',
			'password' => 'SecurePass#2026',
			'mobile'   => '09120001122',
		)
	)
);
// Reset session to guest before verifying duplicate-email registration rejection.
wp_set_current_user( 0 );
$reg_dup_resp = kojaqom_rest_auth_register(
	new WP_REST_Request(
		array(
			'name'     => 'کاربر تکراری',
			'email'    => 'ali@qomtest.ir',
			'password' => 'AnotherPass#2026',
		)
	)
);
$new_uid       = (int) ( $reg_ok_resp->data['user_id'] ?? 0 );
$mob_unique_ok = ( $new_uid > 0 )
	&& kojaqom_is_mobile_taken_by_other( '09120001122', 0 )
	&& ! kojaqom_is_mobile_taken_by_other( '09120001122', $new_uid );
wp_set_current_user( $new_uid );
$prof_bad_pw   = kojaqom_rest_account_update_profile(
	new WP_REST_Request(
		array(
			'display_name'     => 'علی محمدی',
			'current_password' => 'WrongCurrentPass',
			'new_password'     => 'NewStrongPass#99',
		)
	)
);
$prof_ok_resp  = kojaqom_rest_account_update_profile(
	new WP_REST_Request(
		array(
			'display_name'     => 'علی محمدی',
			'current_password' => 'SecurePass#2026',
			'new_password'     => 'NewStrongPass#99',
		)
	)
);
wp_set_current_user( 0 );
$auth_acct_ok = ( 400 === $reg_short_pw->status )
	&& ( 201 === $reg_ok_resp->status )
	&& ( 409 === $reg_dup_resp->status )
	&& $mob_unique_ok
	&& ( 403 === $prof_bad_pw->status )
	&& ( 200 === $prof_ok_resp->status );

// 5) CMS Obsolete Fields Cleanup & Portal Offer Update Endpoint Guard.
$hdr_defs       = kojaqom_get_default_pages_content()['header'] ?? array();
$offer_upd_resp = kojaqom_rest_portal_update_offer( new WP_REST_Request( array( 'id' => 1, 'title' => 'تخفیف' ) ) );
$cms_clean_ok   = ! isset( $hdr_defs['btn_submit'], $hdr_defs['show_submit_btn'] )
	&& isset( $hdr_defs['show_collections_nav'], $hdr_defs['nav_collections'] )
	&& ( $offer_upd_resp instanceof WP_REST_Response && in_array( $offer_upd_resp->status, array( 401, 403 ), true ) );

// 6) Native JWT Authentication for WP REST API (HS256, alg-none rejection, Bearer determine_current_user, rotating refresh, revocation & secret rotation).
$jwt_bad_cred  = kojaqom_rest_jwt_issue_token( new WP_REST_Request( array( 'username' => 'ali@qomtest.ir', 'password' => 'WrongPass!' ) ) );
$jwt_issue_ok  = kojaqom_rest_jwt_issue_token( new WP_REST_Request( array( 'username' => 'ali@qomtest.ir', 'password' => 'NewStrongPass#99' ) ) );
$jwt_access    = (string) ( $jwt_issue_ok->data['token'] ?? '' );
$jwt_refresh   = (string) ( $jwt_issue_ok->data['refresh_token'] ?? '' );
$jwt_val_ok    = kojaqom_rest_jwt_validate_token( new WP_REST_Request( array(), array( 'Authorization' => 'Bearer ' . $jwt_access ) ) );
$jwt_alg_none  = kojaqom_jwt_b64url_encode( '{"typ":"JWT","alg":"none"}' ) . '.' . kojaqom_jwt_b64url_encode( '{"iss":"https://kojaqom.ir","sub":1,"exp":4102444800,"token_type":"access","ver":1,"jti":"x"}' ) . '.';
$jwt_none_rej  = is_wp_error( kojaqom_jwt_decode( $jwt_alg_none, 'access' ) );
$jwt_type_rej  = is_wp_error( kojaqom_jwt_decode( $jwt_refresh, 'access' ) );

$_SERVER['REQUEST_URI']        = '/wp-json/kojaqom/v1/jwt/me';
$_SERVER['HTTP_AUTHORIZATION'] = 'Bearer ' . $jwt_access;
$jwt_resolved_uid              = (int) apply_filters( 'determine_current_user', 0 );
unset( $_SERVER['HTTP_AUTHORIZATION'], $_SERVER['REQUEST_URI'] );

$jwt_ref_1     = kojaqom_rest_jwt_refresh_token( new WP_REST_Request( array( 'refresh_token' => $jwt_refresh ) ) );
$jwt_ref_replay = kojaqom_rest_jwt_refresh_token( new WP_REST_Request( array( 'refresh_token' => $jwt_refresh ) ) );
$jwt_access_2  = (string) ( $jwt_ref_1->data['token'] ?? '' );
kojaqom_jwt_bump_user_version( $new_uid );
$jwt_ver_rev   = is_wp_error( kojaqom_jwt_decode( $jwt_access_2, 'access' ) );

$jwt_issue_3   = kojaqom_rest_jwt_issue_token( new WP_REST_Request( array( 'username' => 'ali@qomtest.ir', 'password' => 'NewStrongPass#99' ) ) );
$jwt_access_3  = (string) ( $jwt_issue_3->data['token'] ?? '' );
kojaqom_jwt_rotate_secret( false );
$jwt_rot_rev   = is_wp_error( kojaqom_jwt_decode( $jwt_access_3, 'access' ) );

$jwt_auth_ok = ( 401 === $jwt_bad_cred->status )
	&& ( 200 === $jwt_issue_ok->status && '' !== $jwt_access && '' !== $jwt_refresh )
	&& ( 200 === $jwt_val_ok->status && 'jwt_auth_valid_token' === ( $jwt_val_ok->data['code'] ?? '' ) )
	&& $jwt_none_rej
	&& $jwt_type_rej
	&& ( $new_uid === $jwt_resolved_uid )
	&& ( 200 === $jwt_ref_1->status && '' !== $jwt_access_2 )
	&& ( 401 === $jwt_ref_replay->status )
	&& $jwt_ver_rev
	&& $jwt_rot_rev;

// 7) Duplicate Active Plan Prevention, Checkout Mutex & Rate Limiter Enforcement.
update_post_meta( 504, '_kojaqom_is_featured', '1' );
update_post_meta( 504, '_kojaqom_is_promoted', '1' );
update_post_meta( 504, '_kojaqom_promotion_expires_at', '2099-12-31' );
$dup_downgrade = kojaqom_check_duplicate_plan_purchase( 10, 504, 'featured' );
$dup_same_vip  = kojaqom_check_duplicate_plan_purchase( 10, 504, 'vip' );
update_post_meta( 504, '_kojaqom_promotion_expires_at', '2026-06-04' );
$renew_near    = kojaqom_check_duplicate_plan_purchase( 10, 504, 'vip' );
set_transient( 'kq_chk_lock_' . md5( '10|504|vip' ), 1, 15 );
$mutex_block   = kojaqom_initiate_plan_payment( 10, 504, 'vip', 'zarinpal' );
delete_transient( 'kq_chk_lock_' . md5( '10|504|vip' ) );
$rl_1          = kojaqom_check_rate_limit( 'smoke_rl_probe', 2, 60 );
$rl_2          = kojaqom_check_rate_limit( 'smoke_rl_probe', 2, 60 );
$rl_3          = kojaqom_check_rate_limit( 'smoke_rl_probe', 2, 60 );
$dup_and_rl_ok = empty( $dup_downgrade['ok'] ) && ( 'active_higher_plan' === ( $dup_downgrade['code'] ?? '' ) )
	&& empty( $dup_same_vip['ok'] ) && ( 'plan_already_active' === ( $dup_same_vip['code'] ?? '' ) )
	&& ! empty( $renew_near['ok'] )
	&& empty( $mutex_block['ok'] ) && ( 'checkout_in_progress' === ( $mutex_block['code'] ?? '' ) )
	&& $rl_1 && $rl_2 && ! $rl_3;

// 8) WP Native REST Hardening (/wp/v2/users & wp/v2/kojaqom_place), XML-RPC disable & geo trash cleanup.
$ep_filtered   = apply_filters(
	'rest_endpoints',
	array(
		'/wp/v2/users'              => array(),
		'/wp/v2/users/(?P<id>[\d]+)' => array(),
		'/kojaqom/v1/places'        => array(),
	)
);
$p502          = new WP_Post();
$p502->ID      = 502;
$rest_p502     = apply_filters( 'rest_prepare_kojaqom_place', new WP_REST_Response( array( 'id' => 502 ), 200 ), $p502, new WP_REST_Request() );
$xmlrpc_off    = ( false === apply_filters( 'xmlrpc_enabled', true ) );
$wpdb->deletes = array();
do_action( 'wp_trash_post', 504 );
$geo_trash_ok  = ! empty( $wpdb->deletes ) && ( false !== strpos( (string) $wpdb->deletes[0]['table'], 'kojaqom_place_geo' ) );
$wp_harden_ok  = ! isset( $ep_filtered['/wp/v2/users'], $ep_filtered['/wp/v2/users/(?P<id>[\d]+)'] )
	&& isset( $ep_filtered['/kojaqom/v1/places'] )
	&& ( $rest_p502 instanceof WP_Error && 'kojaqom_place_unavailable' === $rest_p502->get_error_code() )
	&& $xmlrpc_off
	&& $geo_trash_ok;

// 9) JWT issue_jwt on Citizen Register + strict CORS allowlist matcher.
wp_set_current_user( 0 );
$reg_jwt_resp = kojaqom_rest_auth_register(
	new WP_REST_Request(
		array(
			'name'      => 'مریم قمی',
			'email'     => 'maryam@qomtest.ir',
			'password'  => 'StrongPass#2026',
			'issue_jwt' => 1,
		)
	)
);
wp_set_current_user( 0 );
update_option( 'kojaqom_site_settings', array( 'jwt_cors_origins' => "https://app.kojaqom.ir\n*" ) );
$jwt_reg_cors_ok = ( 201 === $reg_jwt_resp->status )
	&& ! empty( $reg_jwt_resp->data['jwt']['token'] )
	&& ! empty( $reg_jwt_resp->data['jwt']['refresh_token'] )
	&& ( 'https://app.kojaqom.ir' === kojaqom_jwt_match_allowed_origin( 'https://app.kojaqom.ir/' ) )
	&& ( '' === kojaqom_jwt_match_allowed_origin( 'https://evil.example.com' ) )
	&& ( '' === kojaqom_jwt_match_allowed_origin( '*' ) );

// 10) Synced visible counts, two-way article backlinks, uninstall cleanup, form lock & v2.8.0 install guide.
$article_src   = (string) file_get_contents( dirname( __DIR__ ) . '/kojaqom/single-kojaqom_article.php' );
$front_src     = (string) file_get_contents( dirname( __DIR__ ) . '/kojaqom/front-page.php' );
$col_arch_src  = (string) file_get_contents( dirname( __DIR__ ) . '/kojaqom/archive-kojaqom_collection.php' );
$uninstall_src = (string) file_get_contents( dirname( __DIR__ ) . '/kojaqom-core/uninstall.php' );
$readme_src    = (string) file_get_contents( dirname( __DIR__ ) . '/README-INSTALL-FA.txt' );
$main_js_src   = (string) file_get_contents( dirname( __DIR__ ) . '/kojaqom/assets/js/main.js' );
$polish_v28_ok = function_exists( 'kojaqom_count_visible_places_in_term' )
	&& function_exists( 'kojaqom_get_places_linked_to_article' )
	&& ( false !== strpos( $article_src, 'kojaqom_get_places_linked_to_article' ) )
	&& ( false !== strpos( $front_src, 'kojaqom_count_visible_places_in_term' ) )
	&& ( false !== strpos( $col_arch_src, 'kojaqom_get_hidden_or_blocked_place_ids' ) )
	&& ( false !== strpos( $uninstall_src, 'kojaqom_jwt_secret_key' ) )
	&& ( false !== strpos( $uninstall_src, 'kojaqom_jwt_refresh_tokens' ) )
	&& ( false !== strpos( $readme_src, 'v2.8.0' ) )
	&& ( false !== strpos( $readme_src, 'HTTP_AUTHORIZATION' ) )
	&& ( false !== strpos( $main_js_src, 'setFormBusy' ) )
	&& ( false !== strpos( $main_js_src, 'data-kq-checkout-plan-info' ) );

// 11) UI/UX & WCAG 2.1 AA Accessibility Polish verification.
$app_css_src    = (string) file_get_contents( dirname( __DIR__ ) . '/kojaqom/assets/css/app.css' );
$filter_bar_src = (string) file_get_contents( dirname( __DIR__ ) . '/kojaqom/template-parts/places/filter-bar.php' );
$shortcodes_src = (string) file_get_contents( dirname( __DIR__ ) . '/kojaqom-core/includes/shortcodes.php' );
$ui_ux_a11y_ok  = ( false !== strpos( $app_css_src, '.kq-skip-link' ) )
	&& ( false !== strpos( $app_css_src, ':focus-visible' ) )
	&& ( false !== strpos( $app_css_src, '.kq-btn:disabled' ) )
	&& ( false !== strpos( $app_css_src, '.kq-form-status.is-error' ) )
	&& ( false !== strpos( $app_css_src, 'prefers-reduced-motion' ) )
	&& ( false !== strpos( $app_css_src, '.kq-portal-nav' ) )
	&& ( false !== strpos( $app_css_src, '.kq-skeleton' ) )
	&& ( false !== strpos( $header_src, 'kq-skip-link' ) )
	&& ( false !== strpos( $header_src, 'aria-expanded="false"' ) )
	&& ( false !== strpos( $header_src, 'id="kq-main-content"' ) )
	&& ( false !== strpos( $header_src, 'aria-current="page"' ) )
	&& ( false !== strpos( $filter_bar_src, 'kq-filter-advanced' ) )
	&& ( false !== strpos( $single_place_src, 'role="dialog" aria-modal="true"' ) )
	&& ( false !== strpos( $shortcodes_src, 'class="kq-portal-nav"' ) )
	&& ( false !== strpos( $shortcodes_src, 'id="kq-receipt-modal" class="kq-modal"' ) )
	&& ( false !== strpos( $shortcodes_src, 'aria-live="polite"' ) )
	&& ( false !== strpos( $main_js_src, 'function setStatus(' ) )
	&& ( false !== strpos( $main_js_src, 'openAccessibleModal' ) )
	&& ( false !== strpos( $main_js_src, 'aria-expanded' ) );

// Assertions.
$checks = array(
	'CPTs (4)'              => array( count( $GLOBALS['__wp']['cpts'] ), 4 ),
	'Taxonomies (3)'        => array( count( $GLOBALS['__wp']['taxonomies'] ), 3 ),
	'Roles (5)'             => array( count( $GLOBALS['__wp']['roles'] ), 5 ),
	'Shortcodes (14)'       => array( count( $GLOBALS['__wp']['shortcodes'] ), 14 ),
	'Auto-Pages (14)'       => array( count( $GLOBALS['__wp']['pages'] ), 14 ),
	'REST Routes (41)'      => array( count( $GLOBALS['__wp']['rest'] ), 41 ),
	'Admin Menus (10)'      => array( count( $GLOBALS['__wp']['menus'] ), 10 ),
	'SQL Tables (13)'       => array( substr_count( $GLOBALS['__wp']['db_sql'], 'CREATE TABLE' ), 13 ),
	'Pages CMS Tabs (14)'   => array( count( kojaqom_get_pages_editor_schema() ), 14 ),
	'Pages CMS Roundtrip'   => array( $cms_roundtrip_ok ? 1 : 0, 1 ),
	'Jalali Date Helper'    => array( $jalali_ok ? 1 : 0, 1 ),
	'Persian Labels Helper' => array( $label_ok ? 1 : 0, 1 ),
	'Online Plans & Modes'  => array( $online_ok ? 1 : 0, 1 ),
	'Plan Matrix & Ticks'   => array( $ent_ok ? 1 : 0, 1 ),
	'Views & Blog Linking'  => array( $analytics_blog_ok ? 1 : 0, 1 ),
	'Offline Qom Map Pack'  => array( $offline_map_ok ? 1 : 0, 1 ),
	'Violation Block & UX'  => array( $block_and_ux_ok ? 1 : 0, 1 ),
	'User Violation Report' => array( $user_viol_ok ? 1 : 0, 1 ),
	'Display Visibility'    => array( $display_vis_ok ? 1 : 0, 1 ),
	'Guest Report Isolated' => array( $guest_report_iso_ok ? 1 : 0, 1 ),
	'Unavail Place Guards'  => array( $unavail_guards_ok ? 1 : 0, 1 ),
	'WP Login Rate Limit'   => array( $login_rl_ok ? 1 : 0, 1 ),
	'Auth Register/Profile' => array( $auth_acct_ok ? 1 : 0, 1 ),
	'CMS Clean & Offer API' => array( $cms_clean_ok ? 1 : 0, 1 ),
	'JWT WP REST Auth'      => array( $jwt_auth_ok ? 1 : 0, 1 ),
	'No-Dup Plan & RateLim' => array( $dup_and_rl_ok ? 1 : 0, 1 ),
	'WP v2 REST & XMLRPC'   => array( $wp_harden_ok ? 1 : 0, 1 ),
	'JWT Reg & CORS Allow'  => array( $jwt_reg_cors_ok ? 1 : 0, 1 ),
	'Counts/Links/Uninst'   => array( $polish_v28_ok ? 1 : 0, 1 ),
	'UI/UX & A11y Polish'   => array( $ui_ux_a11y_ok ? 1 : 0, 1 ),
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
echo "=== KojaQom PHP Runtime Smoke Test (v2.8.0) ===\n";
foreach ( $checks as $label => $pair ) {
	$ok = $pair[0] === $pair[1];
	echo sprintf( "[%s] %-21s actual=%d expected=%d\n", $ok ? 'PASS' : 'FAIL', $label, $pair[0], $pair[1] );
	if ( ! $ok ) {
		++$failed;
	}
}

if ( $failed > 0 ) {
	fwrite( STDERR, "Smoke test failed ({$failed} assertions).\n" );
	exit( 1 );
}

echo "All runtime registration checks passed with 0 PHP errors/warnings!\n";
