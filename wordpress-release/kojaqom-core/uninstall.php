<?php
/**
 * Uninstall script for KojaQom Core.
 *
 * Only drops custom tables and options if the administrator explicitly
 * opted in via `kojaqom_delete_data_on_uninstall`.
 *
 * @package KojaQomCore
 */

if ( ! defined( 'WP_UNINSTALL_PLUGIN' ) ) {
	exit;
}

if ( ! get_option( 'kojaqom_delete_data_on_uninstall', false ) ) {
	return;
}

global $wpdb;

$tables = array(
	$wpdb->prefix . 'kojaqom_place_geo',
	$wpdb->prefix . 'kojaqom_leads',
	$wpdb->prefix . 'kojaqom_owners',
	$wpdb->prefix . 'kojaqom_branches',
	$wpdb->prefix . 'kojaqom_communications',
	$wpdb->prefix . 'kojaqom_tickets',
	$wpdb->prefix . 'kojaqom_ticket_messages',
	$wpdb->prefix . 'kojaqom_tasks',
	$wpdb->prefix . 'kojaqom_campaigns',
	$wpdb->prefix . 'kojaqom_payments',
	$wpdb->prefix . 'kojaqom_logs',
	$wpdb->prefix . 'kojaqom_offers',
	$wpdb->prefix . 'kojaqom_place_daily_stats',
);

foreach ( $tables as $table ) {
	// Table names are strictly built from trusted prefix and static allowlist above.
	// phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared
	$wpdb->query( "DROP TABLE IF EXISTS `{$table}`" );
}

$options = array(
	'kojaqom_core_db_version',
	'kojaqom_site_settings',
	'kojaqom_plan_entitlements',
	'kojaqom_map_settings',
	'kojaqom_jwt_secret_key',
	'kojaqom_homepage_sections',
	'kojaqom_pages_content',
	'kojaqom_page_ids',
	'kojaqom_demo_seeded',
	'kojaqom_custom_roles_saved',
	'kojaqom_delete_data_on_uninstall',
);

foreach ( $options as $opt ) {
	delete_option( $opt );
}

// Clean KojaQom user metadata (JWT sessions/versions, verified mobile numbers, saved bookmarks).
$user_meta_keys = array(
	'kojaqom_jwt_token_version',
	'kojaqom_jwt_refresh_tokens',
	'kojaqom_mobile',
	'_kojaqom_bookmarks',
);
if ( function_exists( 'delete_metadata' ) ) {
	foreach ( $user_meta_keys as $mkey ) {
		delete_metadata( 'user', 0, $mkey, '', true );
	}
}

// Clean residual KojaQom transients (rate-limits, idempotency, OTP, JWT revocations, checkout locks).
if ( isset( $wpdb->options ) ) {
	$wpdb->query(
		"DELETE FROM {$wpdb->options}
		 WHERE option_name LIKE '\_transient\_kq\_%'
		    OR option_name LIKE '\_transient\_timeout\_kq\_%'
		    OR option_name LIKE '\_transient\_kojaqom\_%'
		    OR option_name LIKE '\_transient\_timeout\_kojaqom\_%'"
	);
}

$roles = array(
	'kojaqom_super_admin',
	'kojaqom_crm_manager',
	'kojaqom_support_editor',
	'kojaqom_analyst',
	'kojaqom_business_owner',
);

foreach ( $roles as $role_slug ) {
	remove_role( $role_slug );
}
