<?php
/**
 * Custom SQL schema for KojaQom Core (11 dedicated tables).
 *
 * @package KojaQomCore
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Return associative array of KojaQom custom table names.
 *
 * @return array<string, string>
 */
function kojaqom_get_tables(): array {
	global $wpdb;
	$p = $wpdb->prefix . 'kojaqom_';

	return array(
		'place_geo'       => $p . 'place_geo',
		'leads'           => $p . 'leads',
		'owners'          => $p . 'owners',
		'branches'        => $p . 'branches',
		'communications'  => $p . 'communications',
		'tickets'         => $p . 'tickets',
		'ticket_messages' => $p . 'ticket_messages',
		'tasks'           => $p . 'tasks',
		'campaigns'       => $p . 'campaigns',
		'payments'        => $p . 'payments',
		'logs'              => $p . 'logs',
		'offers'            => $p . 'offers',
		'place_daily_stats' => $p . 'place_daily_stats',
	);
}

/**
 * Create or update the 12 custom SQL tables using dbDelta.
 */
function kojaqom_core_install_tables(): void {
	global $wpdb;

	require_once ABSPATH . 'wp-admin/includes/upgrade.php';

	$charset_collate = $wpdb->get_charset_collate();
	$t               = kojaqom_get_tables();

	$sql = "
CREATE TABLE {$t['place_geo']} (
	place_id BIGINT(20) UNSIGNED NOT NULL,
	lat DECIMAL(10,7) NOT NULL DEFAULT 34.6416000,
	lng DECIMAL(10,7) NOT NULL DEFAULT 50.8789000,
	place_type VARCHAR(32) NOT NULL DEFAULT 'business',
	price_level VARCHAR(24) NOT NULL DEFAULT 'moderate',
	rating DECIMAL(3,2) NOT NULL DEFAULT 0.00,
	is_featured TINYINT(1) NOT NULL DEFAULT 0,
	is_promoted TINYINT(1) NOT NULL DEFAULT 0,
	promotion_expires_at DATETIME NULL,
	views_count BIGINT(20) UNSIGNED NOT NULL DEFAULT 0,
	phone_clicks BIGINT(20) UNSIGNED NOT NULL DEFAULT 0,
	map_clicks BIGINT(20) UNSIGNED NOT NULL DEFAULT 0,
	social_clicks BIGINT(20) UNSIGNED NOT NULL DEFAULT 0,
	bookmarks_count BIGINT(20) UNSIGNED NOT NULL DEFAULT 0,
	updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
	PRIMARY KEY  (place_id),
	KEY idx_lat_lng (lat, lng),
	KEY idx_promoted (is_promoted, promotion_expires_at),
	KEY idx_featured_rating (is_featured, rating)
) {$charset_collate};

CREATE TABLE {$t['owners']} (
	id BIGINT(20) UNSIGNED NOT NULL AUTO_INCREMENT,
	wp_user_id BIGINT(20) UNSIGNED NULL,
	name VARCHAR(191) NOT NULL,
	phone VARCHAR(40) NOT NULL,
	email VARCHAR(191) NULL,
	brand_name VARCHAR(191) NULL,
	verified TINYINT(1) NOT NULL DEFAULT 0,
	plan_type VARCHAR(24) NOT NULL DEFAULT 'free',
	plan_expires_at DATETIME NULL,
	portal_enabled TINYINT(1) NOT NULL DEFAULT 1,
	is_blocked TINYINT(1) NOT NULL DEFAULT 0,
	blocked_at DATETIME NULL,
	blocked_by BIGINT(20) UNSIGNED NULL,
	internal_violation_note TEXT NULL,
	public_block_notice VARCHAR(255) NULL,
	notes TEXT NULL,
	created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
	updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
	PRIMARY KEY  (id),
	KEY idx_wp_user (wp_user_id),
	KEY idx_phone (phone),
	KEY idx_plan (plan_type, plan_expires_at),
	KEY idx_blocked (is_blocked)
) {$charset_collate};

CREATE TABLE {$t['leads']} (
	id BIGINT(20) UNSIGNED NOT NULL AUTO_INCREMENT,
	business_name VARCHAR(191) NOT NULL,
	place_type VARCHAR(32) NOT NULL DEFAULT 'business',
	category_slug VARCHAR(120) NOT NULL DEFAULT '',
	neighborhood_slug VARCHAR(120) NOT NULL DEFAULT '',
	phone VARCHAR(40) NOT NULL,
	owner_name VARCHAR(191) NOT NULL,
	address TEXT NOT NULL,
	website VARCHAR(255) NOT NULL DEFAULT '',
	instagram VARCHAR(120) NOT NULL DEFAULT '',
	eitaa VARCHAR(120) NOT NULL DEFAULT '',
	telegram VARCHAR(120) NOT NULL DEFAULT '',
	delivery_scope VARCHAR(32) NOT NULL DEFAULT '',
	description TEXT NULL,
	lat DECIMAL(10,7) NULL,
	lng DECIMAL(10,7) NULL,
	status VARCHAR(24) NOT NULL DEFAULT 'pending',
	crm_stage VARCHAR(32) NOT NULL DEFAULT 'new_lead',
	source VARCHAR(32) NOT NULL DEFAULT 'website_form',
	priority_score SMALLINT(5) UNSIGNED NOT NULL DEFAULT 50,
	assigned_to VARCHAR(120) NOT NULL DEFAULT 'تیم فروش کجاقم',
	estimated_value BIGINT(20) UNSIGNED NOT NULL DEFAULT 0,
	next_followup DATETIME NULL,
	rejection_reason TEXT NULL,
	owner_id BIGINT(20) UNSIGNED NULL,
	created_place_id BIGINT(20) UNSIGNED NULL,
	created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
	updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
	PRIMARY KEY  (id),
	KEY idx_stage_status (crm_stage, status),
	KEY idx_phone (phone),
	KEY idx_owner (owner_id)
) {$charset_collate};

CREATE TABLE {$t['branches']} (
	id BIGINT(20) UNSIGNED NOT NULL AUTO_INCREMENT,
	owner_id BIGINT(20) UNSIGNED NOT NULL,
	place_id BIGINT(20) UNSIGNED NULL,
	title VARCHAR(191) NOT NULL,
	manager_name VARCHAR(191) NOT NULL DEFAULT '',
	phone VARCHAR(40) NOT NULL DEFAULT '',
	neighborhood_slug VARCHAR(120) NOT NULL DEFAULT '',
	address TEXT NOT NULL,
	working_hours_label VARCHAR(191) NOT NULL DEFAULT '',
	is_primary TINYINT(1) NOT NULL DEFAULT 0,
	status VARCHAR(24) NOT NULL DEFAULT 'active',
	created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
	PRIMARY KEY  (id),
	KEY idx_owner_place (owner_id, place_id)
) {$charset_collate};

CREATE TABLE {$t['communications']} (
	id BIGINT(20) UNSIGNED NOT NULL AUTO_INCREMENT,
	comm_type VARCHAR(24) NOT NULL DEFAULT 'call',
	target_type VARCHAR(32) NOT NULL DEFAULT 'submission',
	target_id BIGINT(20) UNSIGNED NOT NULL DEFAULT 0,
	target_name VARCHAR(191) NOT NULL DEFAULT '',
	contact_info VARCHAR(191) NOT NULL DEFAULT '',
	subject VARCHAR(191) NOT NULL DEFAULT '',
	summary TEXT NOT NULL,
	agent_name VARCHAR(120) NOT NULL DEFAULT '',
	direction VARCHAR(16) NOT NULL DEFAULT 'inbound',
	is_read TINYINT(1) NOT NULL DEFAULT 0,
	created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
	PRIMARY KEY  (id),
	KEY idx_target (target_type, target_id),
	KEY idx_type_created (comm_type, created_at)
) {$charset_collate};

CREATE TABLE {$t['tickets']} (
	id BIGINT(20) UNSIGNED NOT NULL AUTO_INCREMENT,
	owner_id BIGINT(20) UNSIGNED NOT NULL DEFAULT 0,
	reporter_user_id BIGINT(20) UNSIGNED NOT NULL DEFAULT 0,
	place_id BIGINT(20) UNSIGNED NULL,
	subject VARCHAR(191) NOT NULL,
	category VARCHAR(32) NOT NULL DEFAULT 'content_edit',
	priority VARCHAR(16) NOT NULL DEFAULT 'normal',
	status VARCHAR(24) NOT NULL DEFAULT 'open',
	assigned_to VARCHAR(120) NOT NULL DEFAULT 'پشتیبانی اصناف',
	created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
	updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
	PRIMARY KEY  (id),
	KEY idx_owner_status (owner_id, status),
	KEY idx_reporter_status (reporter_user_id, status),
	KEY idx_place (place_id)
) {$charset_collate};

CREATE TABLE {$t['ticket_messages']} (
	id BIGINT(20) UNSIGNED NOT NULL AUTO_INCREMENT,
	ticket_id BIGINT(20) UNSIGNED NOT NULL,
	sender_role VARCHAR(16) NOT NULL DEFAULT 'owner',
	sender_name VARCHAR(191) NOT NULL,
	body TEXT NOT NULL,
	created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
	PRIMARY KEY  (id),
	KEY idx_ticket (ticket_id)
) {$charset_collate};

CREATE TABLE {$t['tasks']} (
	id BIGINT(20) UNSIGNED NOT NULL AUTO_INCREMENT,
	title VARCHAR(191) NOT NULL,
	target_type VARCHAR(32) NULL,
	target_id BIGINT(20) UNSIGNED NULL,
	target_name VARCHAR(191) NULL,
	assignee_name VARCHAR(120) NOT NULL DEFAULT 'تیم CRM',
	assignee_role VARCHAR(40) NOT NULL DEFAULT 'kojaqom_crm_manager',
	due_date DATE NULL,
	priority VARCHAR(16) NOT NULL DEFAULT 'medium',
	status VARCHAR(24) NOT NULL DEFAULT 'new',
	completed TINYINT(1) NOT NULL DEFAULT 0,
	created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
	PRIMARY KEY  (id),
	KEY idx_status_due (status, due_date),
	KEY idx_completed (completed)
) {$charset_collate};

CREATE TABLE {$t['campaigns']} (
	id BIGINT(20) UNSIGNED NOT NULL AUTO_INCREMENT,
	title VARCHAR(191) NOT NULL,
	owner_id BIGINT(20) UNSIGNED NOT NULL,
	place_id BIGINT(20) UNSIGNED NOT NULL,
	slot_type VARCHAR(32) NOT NULL DEFAULT 'homepage_featured',
	status VARCHAR(24) NOT NULL DEFAULT 'active',
	start_date DATETIME NOT NULL,
	end_date DATETIME NOT NULL,
	budget_toman BIGINT(20) UNSIGNED NOT NULL DEFAULT 0,
	impressions BIGINT(20) UNSIGNED NOT NULL DEFAULT 0,
	clicks BIGINT(20) UNSIGNED NOT NULL DEFAULT 0,
	created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
	PRIMARY KEY  (id),
	KEY idx_status_dates (status, end_date),
	KEY idx_owner_place (owner_id, place_id)
) {$charset_collate};

CREATE TABLE {$t['payments']} (
	id BIGINT(20) UNSIGNED NOT NULL AUTO_INCREMENT,
	owner_id BIGINT(20) UNSIGNED NOT NULL,
	place_id BIGINT(20) UNSIGNED NOT NULL DEFAULT 0,
	plan_type VARCHAR(24) NOT NULL DEFAULT 'featured',
	amount_toman BIGINT(20) UNSIGNED NOT NULL DEFAULT 0,
	gateway VARCHAR(32) NOT NULL DEFAULT 'zarinpal',
	authority VARCHAR(120) NOT NULL,
	ref_id VARCHAR(64) NOT NULL DEFAULT '',
	card_pan VARCHAR(32) NOT NULL DEFAULT '',
	status VARCHAR(24) NOT NULL DEFAULT 'pending',
	created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
	verified_at DATETIME NULL,
	PRIMARY KEY  (id),
	UNIQUE KEY uniq_authority (authority),
	KEY idx_owner_status (owner_id, status),
	KEY idx_ref_id (ref_id)
) {$charset_collate};

CREATE TABLE {$t['logs']} (
	id BIGINT(20) UNSIGNED NOT NULL AUTO_INCREMENT,
	log_type VARCHAR(24) NOT NULL DEFAULT 'audit',
	event_key VARCHAR(64) NOT NULL DEFAULT '',
	provider VARCHAR(32) NOT NULL DEFAULT '',
	recipient VARCHAR(120) NOT NULL DEFAULT '',
	status VARCHAR(16) NOT NULL DEFAULT 'info',
	ref_id VARCHAR(80) NOT NULL DEFAULT '',
	actor_id BIGINT(20) UNSIGNED NOT NULL DEFAULT 0,
	actor_name VARCHAR(120) NOT NULL DEFAULT '',
	summary VARCHAR(255) NOT NULL DEFAULT '',
	details TEXT NULL,
	created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
	PRIMARY KEY  (id),
	KEY idx_type_created (log_type, created_at),
	KEY idx_status (status)
) {$charset_collate};

CREATE TABLE {$t['offers']} (
	id BIGINT(20) UNSIGNED NOT NULL AUTO_INCREMENT,
	owner_id BIGINT(20) UNSIGNED NOT NULL DEFAULT 0,
	place_id BIGINT(20) UNSIGNED NOT NULL DEFAULT 0,
	title VARCHAR(191) NOT NULL,
	description TEXT NULL,
	coupon_code VARCHAR(64) NOT NULL DEFAULT '',
	discount_label VARCHAR(80) NOT NULL DEFAULT '',
	offer_scope VARCHAR(24) NOT NULL DEFAULT 'both',
	starts_at DATETIME NULL,
	expires_at DATETIME NOT NULL,
	status VARCHAR(24) NOT NULL DEFAULT 'active',
	usage_clicks BIGINT(20) UNSIGNED NOT NULL DEFAULT 0,
	created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
	updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
	PRIMARY KEY  (id),
	KEY idx_status_expires (status, expires_at),
	KEY idx_place (place_id),
	KEY idx_owner (owner_id)
) {$charset_collate};

CREATE TABLE {$t['place_daily_stats']} (
	id BIGINT(20) UNSIGNED NOT NULL AUTO_INCREMENT,
	place_id BIGINT(20) UNSIGNED NOT NULL,
	stat_date DATE NOT NULL,
	views_count BIGINT(20) UNSIGNED NOT NULL DEFAULT 0,
	phone_clicks BIGINT(20) UNSIGNED NOT NULL DEFAULT 0,
	map_clicks BIGINT(20) UNSIGNED NOT NULL DEFAULT 0,
	social_clicks BIGINT(20) UNSIGNED NOT NULL DEFAULT 0,
	PRIMARY KEY  (id),
	UNIQUE KEY uniq_place_day (place_id, stat_date),
	KEY idx_stat_date (stat_date)
) {$charset_collate};
";

	dbDelta( $sql );
	update_option( 'kojaqom_core_db_version', KOJAQOM_CORE_DB_VERSION );
}
