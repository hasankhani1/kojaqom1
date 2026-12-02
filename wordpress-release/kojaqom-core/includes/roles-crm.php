<?php
/**
 * RBAC: Operational roles, Main-Admin Editable Capability Matrix & Per-User Permission Overrides.
 *
 * Security principles:
 * - Only the Main WordPress Administrator (`manage_options` + `administrator` role) can edit role or user permissions.
 * - `administrator` role and the currently logged-in main admin cannot be stripped of admin capabilities (anti-lockout).
 * - Only explicitly allowlisted operational & editorial capabilities may be granted/revoked via the UI.
 *
 * @package KojaQomCore
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Verify that the current user is the Main WordPress Administrator.
 */
function kojaqom_is_main_admin(): bool {
	if ( ! function_exists( 'current_user_can' ) || ! current_user_can( 'manage_options' ) ) {
		return false;
	}
	if ( function_exists( 'is_multisite' ) && is_multisite() && function_exists( 'is_super_admin' ) && is_super_admin() ) {
		return true;
	}
	$user = function_exists( 'wp_get_current_user' ) ? wp_get_current_user() : null;
	return $user instanceof WP_User && in_array( 'administrator', (array) $user->roles, true );
}

/**
 * Return the allowlisted catalog of capabilities editable by the Main Admin, grouped with Persian labels.
 *
 * @return array<string, array{group:string, label:string, desc:string}>
 */
function kojaqom_get_editable_capabilities(): array {
	return array(
		// CRM & KojaQom Platform Capabilities.
		'kojaqom_access_crm'       => array(
			'group' => 'crm',
			'label' => 'ورود به داشبورد CRM',
			'desc'  => 'مشاهده منو و پیشخوان کجاقم CRM',
		),
		'kojaqom_manage_leads'     => array(
			'group' => 'crm',
			'label' => 'مدیریت سرنخ‌ها و انتشار مکان',
			'desc'  => 'بررسی درخواست‌های ثبت مکان و تبدیل به مکان منتشرشده',
		),
		'kojaqom_manage_owners'    => array(
			'group' => 'crm',
			'label' => 'مدیریت صاحبان کسب‌وکار و شعب',
			'desc'  => 'ایجاد، ویرایش مالکین و تایید/رد شعب',
		),
		'kojaqom_manage_tickets'   => array(
			'group' => 'crm',
			'label' => 'پاسخ‌گویی به تیکت‌ها و گزارش‌ها',
			'desc'  => 'مشاهده و پاسخ به تیکت‌های اصناف و گزارش خطاها',
		),
		'kojaqom_manage_tasks'     => array(
			'group' => 'crm',
			'label' => 'مدیریت وظایف و ارتباطات',
			'desc'  => 'ثبت وظایف پیگیری، تماس‌ها و پیام‌های تماس با ما',
		),
		'kojaqom_manage_campaigns' => array(
			'group' => 'crm',
			'label' => 'مدیریت کمپین‌ها و VIP',
			'desc'  => 'ایجاد، توقف یا حذف کمپین‌های تبلیغاتی و پین طلایی',
		),
		'kojaqom_view_reports'     => array(
			'group' => 'crm',
			'label' => 'گزارش‌های تحلیلی و CSV',
			'desc'  => 'مشاهده آمار فروش، تراکنش‌ها و دانلود خروجی CSV',
		),
		'kojaqom_manage_settings'  => array(
			'group' => 'crm',
			'label' => 'تنظیمات سیستم و ویرایش صفحات',
			'desc'  => 'ویرایش چیدمان، صفحات نمایشی، درگاه پرداخت و پیامک',
		),
		'kojaqom_access_portal'    => array(
			'group' => 'crm',
			'label' => 'دسترسی به پرتال صاحبان کسب‌وکار',
			'desc'  => 'استفاده از پرتال اصناف برای مدیریت مکان متصل',
		),
		// WordPress Editorial & Content Capabilities.
		'edit_posts'               => array(
			'group' => 'editorial',
			'label' => 'ویرایش مکان‌ها و مطالب خود',
			'desc'  => 'ساخت و ویرایش پیش‌نویس مکان، رویداد و مقاله',
		),
		'publish_posts'            => array(
			'group' => 'editorial',
			'label' => 'انتشار مستقیم مکان و محتوا',
			'desc'  => 'انتشار عمومی بدون نیاز به تایید مدیر',
		),
		'edit_others_posts'        => array(
			'group' => 'editorial',
			'label' => 'ویرایش مکان‌ها و مطالب دیگران',
			'desc'  => 'ویرایش پست‌های ثبت‌شده توسط سایر کاربران',
		),
		'delete_posts'             => array(
			'group' => 'editorial',
			'label' => 'حذف مکان‌ها و مطالب خود',
			'desc'  => 'انتقال مطالب خود به زباله‌دان',
		),
		'delete_others_posts'      => array(
			'group' => 'editorial',
			'label' => 'حذف مکان‌ها و مطالب دیگران',
			'desc'  => 'حذف محتوای ثبت‌شده توسط سایر کاربران',
		),
		'upload_files'             => array(
			'group' => 'editorial',
			'label' => 'آپلود تصویر و فایل رسانه',
			'desc'  => 'بارگذاری تصاویر مکان و گالری در کتابخانه رسانه',
		),
		'moderate_comments'        => array(
			'group' => 'editorial',
			'label' => 'مدیریت دیدگاه‌ها و امتیازها',
			'desc'  => 'تایید، پاسخ یا حذف نظرات کاربران در مکان‌ها',
		),
		'manage_categories'        => array(
			'group' => 'editorial',
			'label' => 'مدیریت دسته‌بندی‌ها و محله‌ها',
			'desc'  => 'افزودن و ویرایش دسته‌ها، محله‌ها و امکانات مکان',
		),
	);
}

/**
 * Default capability definitions for the 5 KojaQom roles.
 *
 * @return array<string, array{label:string, caps:array<string, bool>}>
 */
function kojaqom_get_default_role_definitions(): array {
	return array(
		'kojaqom_super_admin'    => array(
			'label' => 'مدیر ارشد کجاقم',
			'caps'  => array(
				'read'                     => true,
				'edit_posts'               => true,
				'publish_posts'            => true,
				'edit_others_posts'        => true,
				'delete_posts'             => true,
				'delete_others_posts'      => true,
				'upload_files'             => true,
				'moderate_comments'        => true,
				'manage_categories'        => true,
				'kojaqom_access_crm'       => true,
				'kojaqom_manage_leads'     => true,
				'kojaqom_manage_owners'    => true,
				'kojaqom_manage_tickets'   => true,
				'kojaqom_manage_tasks'     => true,
				'kojaqom_manage_campaigns' => true,
				'kojaqom_manage_settings'  => true,
				'kojaqom_view_reports'     => true,
			),
		),
		'kojaqom_crm_manager'    => array(
			'label' => 'مدیر فروش، تبلیغات و CRM',
			'caps'  => array(
				'read'                     => true,
				'kojaqom_access_crm'       => true,
				'kojaqom_manage_leads'     => true,
				'kojaqom_manage_owners'    => true,
				'kojaqom_manage_tickets'   => true,
				'kojaqom_manage_tasks'     => true,
				'kojaqom_manage_campaigns' => true,
				'kojaqom_view_reports'     => true,
			),
		),
		'kojaqom_support_editor' => array(
			'label' => 'ویراستار محتوا و پشتیبانی اصناف',
			'caps'  => array(
				'read'                   => true,
				'edit_posts'             => true,
				'publish_posts'          => true,
				'edit_others_posts'      => true,
				'upload_files'           => true,
				'moderate_comments'      => true,
				'kojaqom_access_crm'     => true,
				'kojaqom_manage_tickets' => true,
				'kojaqom_manage_tasks'   => true,
			),
		),
		'kojaqom_analyst'        => array(
			'label' => 'تحلیلگر و ناظر گزارش‌ها',
			'caps'  => array(
				'read'                 => true,
				'kojaqom_access_crm'   => true,
				'kojaqom_view_reports' => true,
			),
		),
		'kojaqom_business_owner' => array(
			'label' => 'صاحب کسب‌وکار (پرتال اصناف)',
			'caps'  => array(
				'read'                  => true,
				'kojaqom_access_portal' => true,
				'edit_posts'            => false,
				'publish_posts'         => false,
				'delete_posts'          => false,
			),
		),
	);
}

/**
 * Register KojaQom organizational roles and capabilities.
 *
 * @param bool $force_reset When true, resets all 5 KojaQom roles back to factory defaults.
 */
function kojaqom_core_register_roles( bool $force_reset = false ): void {
	$all_crm_caps = array(
		'kojaqom_access_crm',
		'kojaqom_manage_leads',
		'kojaqom_manage_owners',
		'kojaqom_manage_tickets',
		'kojaqom_manage_tasks',
		'kojaqom_manage_campaigns',
		'kojaqom_manage_settings',
		'kojaqom_view_reports',
		'kojaqom_access_portal',
	);

	// Always guarantee native WordPress administrator holds all KojaQom capabilities.
	$admin_role = get_role( 'administrator' );
	if ( $admin_role instanceof WP_Role ) {
		foreach ( $all_crm_caps as $cap ) {
			$admin_role->add_cap( $cap );
		}
	}

	$custom_saved     = (bool) get_option( 'kojaqom_custom_roles_saved', false );
	$role_definitions = kojaqom_get_default_role_definitions();

	foreach ( $role_definitions as $slug => $def ) {
		$existing = get_role( $slug );
		if ( $force_reset || ! $custom_saved || ! ( $existing instanceof WP_Role ) ) {
			remove_role( $slug );
			add_role( $slug, $def['label'], $def['caps'] );
		}
	}

	if ( $force_reset ) {
		update_option( 'kojaqom_custom_roles_saved', 0 );
	}
}

/**
 * Return all non-administrator roles available for permission matrix editing.
 *
 * @return array<string, string> slug => label
 */
function kojaqom_get_editable_roles_list(): array {
	$defaults = kojaqom_get_default_role_definitions();
	$list     = array();
	foreach ( $defaults as $slug => $def ) {
		if ( get_role( $slug ) instanceof WP_Role ) {
			$list[ $slug ] = $def['label'];
		}
	}

	if ( function_exists( 'wp_roles' ) ) {
		$wp_roles = wp_roles();
		if ( is_object( $wp_roles ) && ! empty( $wp_roles->role_names ) ) {
			$wp_labels = array(
				'editor'      => 'ویرایشگر وردپرس (Editor)',
				'author'      => 'نویسنده وردپرس (Author)',
				'contributor' => 'مشارکت‌کننده وردپرس (Contributor)',
				'subscriber'  => 'مشترک عادی (Subscriber)',
			);
			foreach ( $wp_roles->role_names as $slug => $name ) {
				if ( 'administrator' === $slug || isset( $list[ $slug ] ) ) {
					continue;
				}
				$list[ $slug ] = $wp_labels[ $slug ] ?? (string) $name;
			}
		}
	}

	return $list;
}

/**
 * Prevent business owners (without CRM or editorial access) from entering wp-admin directly; redirect to Business Portal.
 */
add_action(
	'admin_init',
	static function (): void {
		if ( wp_doing_ajax() || ( defined( 'REST_REQUEST' ) && REST_REQUEST ) ) {
			return;
		}
		$user = wp_get_current_user();
		if (
			$user instanceof WP_User
			&& in_array( 'kojaqom_business_owner', (array) $user->roles, true )
			&& ! current_user_can( 'kojaqom_access_crm' )
			&& ! current_user_can( 'edit_posts' )
		) {
			wp_safe_redirect( kojaqom_get_page_url( 'business_portal', 'business-portal' ) );
			exit;
		}
	}
);

/**
 * Resolve the KojaQom Owner row linked to the currently logged-in WordPress user.
 *
 * @param int $user_id WordPress user ID.
 * @return object|null
 */
function kojaqom_get_owner_by_wp_user( int $user_id ): ?object {
	if ( $user_id <= 0 ) {
		return null;
	}
	global $wpdb;
	$t   = kojaqom_get_tables();
	$row = $wpdb->get_row(
		$wpdb->prepare( "SELECT * FROM {$t['owners']} WHERE wp_user_id = %d LIMIT 1", $user_id )
	);

	return $row ?: null;
}

/**
 * Verify that an owner ID actually owns a given Place post ID.
 */
function kojaqom_owner_owns_place( int $owner_id, int $place_id ): bool {
	if ( $owner_id <= 0 || $place_id <= 0 ) {
		return false;
	}
	$linked_owner = (int) get_post_meta( $place_id, '_kojaqom_owner_id', true );
	return $linked_owner === $owner_id;
}

/**
 * Check whether an owner record is currently blocked (suspended for violation).
 */
function kojaqom_is_owner_blocked( ?object $owner ): bool {
	return is_object( $owner ) && ! empty( $owner->is_blocked );
}

/**
 * Verify that an owner record exists, is NOT blocked, and has full Business Portal access enabled.
 * Blocked owners automatically fail this check so all edit/media/offer/branch/checkout routes lock immediately.
 */
function kojaqom_is_owner_portal_active( ?object $owner ): bool {
	return is_object( $owner ) && ! empty( $owner->portal_enabled ) && empty( $owner->is_blocked );
}

/**
 * Verify whether an owner is allowed to access the Support Tickets section (active OR blocked-for-violation).
 */
function kojaqom_can_owner_use_tickets( ?object $owner ): bool {
	if ( ! is_object( $owner ) ) {
		return false;
	}
	return kojaqom_is_owner_portal_active( $owner ) || kojaqom_is_owner_blocked( $owner );
}
