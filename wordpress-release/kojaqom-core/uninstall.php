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
);

foreach ( $tables as $table ) {
	// Table names are strictly built from trusted prefix and static allowlist above.
	// phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared
	$wpdb->query( "DROP TABLE IF EXISTS `{$table}`" );
}

$options = array(
	'kojaqom_core_db_version',
	'kojaqom_site_settings',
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

$roles = array(
	'kojaqom_super_admin',
	'kojaqom_crm_manager',
	'kojaqom_support_editor',
	'kojaqom_analyst',
	'kojaqom_business_owner',
	// Legacy v1.x role slugs.
	'kojaqom_sales_supervisor',
	'kojaqom_crm_agent',
	'kojaqom_support_agent',
	'kojaqom_content_editor',
	'kojaqom_ads_manager',
	'kojaqom_viewer',
);

foreach ( $roles as $role_slug ) {
	remove_role( $role_slug );
}
