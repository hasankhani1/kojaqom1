<?php
/**
 * Complete WordPress Admin CRM Suite (v2.8.0 — 10 operational subpages):
 * 1. Dashboard Overview
 * 2. Leads & Pipeline (search, filter, pagination, collapsible CRM editor, 1-click publish + auto portal account)
 * 3. Business Owners & Branches (search, pagination for both owners & branches, full edit/sync, safe orphan cleanup)
 * 4. Support Tickets & Reports (full thread view, 1-click Ownership Claim approval, admin reply, status control)
 * 5. Tasks & Communications (search/filter/pagination for tasks & inbox, contact messages, manual call logs)
 * 6. Campaigns & VIP Slots (search/filter/pagination, pause/resume/end/delete with live Place VIP sync)
 * 7. CRM Analytics & Reports + UTF-8 BOM CSV Exports (`admin-reports.php`)
 * 8. System Management Display Pages Editor (`pages-cms.php`)
 * 9. Homepage 10-Section Layout Editor, Site, ZarinPal/Zibal & Melipayamak/Kavenegar Settings, Demo Seeder
 * 10. Main Admin RBAC Permissions Matrix, Per-User Overrides & Security/SMS Audit Logs
 *
 * @package KojaQomCore
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

add_action(
	'admin_menu',
	static function (): void {
		add_menu_page( 'داشبورد کجاقم CRM', 'کجاقم CRM', 'kojaqom_access_crm', 'kojaqom-crm', 'kojaqom_admin_render_dashboard', 'dashicons-store', 26 );
		add_submenu_page( 'kojaqom-crm', 'سرنخ‌ها و پایپ‌لاین فروش', 'سرنخ‌ها و درخواست‌ها', 'kojaqom_manage_leads', 'kojaqom-crm-leads', 'kojaqom_admin_render_leads' );
		add_submenu_page( 'kojaqom-crm', 'صاحبان کسب‌وکار و شعب', 'صاحبان کسب‌وکار و شعب', 'kojaqom_manage_owners', 'kojaqom-crm-owners', 'kojaqom_admin_render_owners' );
		add_submenu_page( 'kojaqom-crm', 'تیکت‌های اصناف و گزارش‌ها', 'تیکت‌ها و گزارش‌ها', 'kojaqom_manage_tickets', 'kojaqom-crm-tickets', 'kojaqom_admin_render_tickets' );
		add_submenu_page( 'kojaqom-crm', 'وظایف و پیام‌های تماس', 'وظایف و ارتباطات', 'kojaqom_manage_tasks', 'kojaqom-crm-tasks', 'kojaqom_admin_render_tasks' );
		add_submenu_page( 'kojaqom-crm', 'کمپین‌ها و جایگاه‌های VIP', 'کمپین‌ها و VIP', 'kojaqom_manage_campaigns', 'kojaqom-crm-campaigns', 'kojaqom_admin_render_campaigns' );
		add_submenu_page( 'kojaqom-crm', 'گزارش‌های تحلیلی و خروجی CSV', 'گزارش‌ها و خروجی CSV', 'kojaqom_view_reports', 'kojaqom-crm-reports', 'kojaqom_admin_render_reports' );
		add_submenu_page( 'kojaqom-crm', 'ویرایشگر کل صفحات نمایشی سایت', 'ویرایش صفحات نمایشی', 'kojaqom_manage_settings', 'kojaqom-crm-pages-editor', 'kojaqom_admin_render_pages_editor' );
		add_submenu_page( 'kojaqom-crm', 'چیدمان، تنظیمات، درگاه و پیامک', 'تنظیمات و درگاه‌ها', 'kojaqom_manage_settings', 'kojaqom-crm-settings', 'kojaqom_admin_render_settings' );
		add_submenu_page( 'kojaqom-crm', 'مدیریت سطوح دسترسی نقش‌ها و افراد', 'سطوح دسترسی', 'manage_options', 'kojaqom-crm-permissions', 'kojaqom_admin_render_permissions' );
	}
);

/**
 * Helper: Recompute whether a place still has any active VIP campaign and sync post meta + geo table.
 */
function kojaqom_sync_place_campaign_flag( int $place_id ): void {
	if ( $place_id <= 0 || 'kojaqom_place' !== get_post_type( $place_id ) ) {
		return;
	}
	global $wpdb;
	$t      = kojaqom_get_tables();
	$active = $wpdb->get_row(
		$wpdb->prepare(
			"SELECT end_date FROM {$t['campaigns']} WHERE place_id = %d AND status = 'active' ORDER BY end_date DESC LIMIT 1",
			$place_id
		)
	);
	if ( $active ) {
		update_post_meta( $place_id, '_kojaqom_is_promoted', '1' );
		update_post_meta( $place_id, '_kojaqom_is_featured', '1' );
		update_post_meta( $place_id, '_kojaqom_promotion_expires_at', substr( (string) $active->end_date, 0, 10 ) );
	} else {
		update_post_meta( $place_id, '_kojaqom_is_promoted', '0' );
		update_post_meta( $place_id, '_kojaqom_promotion_expires_at', '' );
	}
	kojaqom_sync_place_geo_row( $place_id );
}

/**
 * Helper: Synchronize all published places owned by an owner when their plan changes manually in CRM.
 */
function kojaqom_sync_owner_places_plan( int $owner_id, string $plan_type, ?string $expires_at = null ): void {
	if ( $owner_id <= 0 ) {
		return;
	}
	$place_ids = get_posts(
		array(
			'post_type'      => 'kojaqom_place',
			'post_status'    => array( 'publish', 'pending', 'draft' ),
			'posts_per_page' => -1,
			'fields'         => 'ids',
			'no_found_rows'  => true,
			'meta_query'     => array(
				array(
					'key'   => '_kojaqom_owner_id',
					'value' => $owner_id,
				),
			),
		)
	);
	$exp_ymd = $expires_at ? substr( $expires_at, 0, 10 ) : '';
	foreach ( $place_ids as $pid ) {
		$pid = (int) $pid;
		if ( 'vip' === $plan_type ) {
			update_post_meta( $pid, '_kojaqom_is_featured', '1' );
			update_post_meta( $pid, '_kojaqom_is_promoted', '1' );
			if ( '' !== $exp_ymd ) {
				update_post_meta( $pid, '_kojaqom_promotion_expires_at', $exp_ymd );
			}
			kojaqom_sync_place_geo_row( $pid );
		} elseif ( 'featured' === $plan_type ) {
			kojaqom_sync_place_campaign_flag( $pid );
			update_post_meta( $pid, '_kojaqom_is_featured', '1' );
			if ( '' !== $exp_ymd && '' === (string) get_post_meta( $pid, '_kojaqom_promotion_expires_at', true ) ) {
				update_post_meta( $pid, '_kojaqom_promotion_expires_at', $exp_ymd );
			}
			kojaqom_sync_place_geo_row( $pid );
		} else {
			kojaqom_sync_place_campaign_flag( $pid );
			if ( '1' !== (string) get_post_meta( $pid, '_kojaqom_is_promoted', true ) ) {
				update_post_meta( $pid, '_kojaqom_is_featured', '0' );
				kojaqom_sync_place_geo_row( $pid );
			}
		}
	}
}

/**
 * Helper: Auto-provision a WordPress portal account with role `kojaqom_business_owner` and link to CRM owner.
 *
 * @return array{user_id:int,username:string}
 */
function kojaqom_provision_owner_wp_user( int $owner_id, string $display_name, string $phone, string $email = '' ): array {
	global $wpdb;
	$t      = kojaqom_get_tables();
	$digits = preg_replace( '/\D+/', '', $phone ) ?: (string) $owner_id;
	$base   = sanitize_user( 'kq_' . $digits, true );
	$uname  = '' !== $base ? $base : ( 'kq_owner_' . $owner_id );
	$suffix = 1;
	while ( username_exists( $uname ) ) {
		$uname = $base . '_' . $suffix;
		++$suffix;
	}
	$uemail = ( '' !== $email && is_email( $email ) && ! email_exists( $email ) )
		? $email
		: ( $uname . '@kojaqom.local' );

	$uid = wp_insert_user(
		array(
			'user_login'   => $uname,
			'user_pass'    => wp_generate_password( 16, true ),
			'user_email'   => $uemail,
			'display_name' => $display_name ?: $uname,
			'role'         => 'kojaqom_business_owner',
		)
	);
	if ( is_wp_error( $uid ) || (int) $uid <= 0 ) {
		return array( 'user_id' => 0, 'username' => '' );
	}
	$wpdb->update(
		$t['owners'],
		array( 'wp_user_id' => (int) $uid, 'updated_at' => current_time( 'mysql' ) ),
		array( 'id' => $owner_id ),
		array( '%d', '%s' ),
		array( '%d' )
	);
	if ( '' !== $email && is_email( $email ) ) {
		wp_new_user_notification( (int) $uid, null, 'user' );
	}
	return array( 'user_id' => (int) $uid, 'username' => $uname );
}

/**
 * Process all WP-Admin POST actions with strict nonce & capability checks.
 */
add_action(
	'admin_init',
	static function (): void {
		if ( ! is_admin() || empty( $_POST['kojaqom_admin_action'] ) ) {
			return;
		}

		global $wpdb;
		$t      = kojaqom_get_tables();
		$action = sanitize_key( wp_unslash( $_POST['kojaqom_admin_action'] ) );

		// 1. Seed Demo Data.
		if ( 'seed_demo' === $action ) {
			if ( ! current_user_can( 'kojaqom_manage_settings' ) ) {
				wp_die( 'دسترسی غیرمجاز' );
			}
			check_admin_referer( 'kojaqom_seed_demo_nonce' );
			$summary = kojaqom_seed_demo_data();
			set_transient(
				'kojaqom_admin_notice',
				sprintf( 'داده‌های نمونه شهر قم نصب شد: %d مکان، %d دسته، %d محله و %d رکورد CRM.', $summary['places'], $summary['categories'], $summary['neighborhoods'], $summary['crm_records'] ),
				30
			);
			wp_safe_redirect( admin_url( 'admin.php?page=kojaqom-crm-settings' ) );
			exit;
		}

		// 2. Save Site, Payment Gateways (ZarinPal & Zibal) & SMS Gateways (Melipayamak & Kavenegar) Settings.
		if ( 'save_settings' === $action ) {
			if ( ! current_user_can( 'kojaqom_manage_settings' ) ) {
				wp_die( 'دسترسی غیرمجاز' );
			}
			check_admin_referer( 'kojaqom_save_settings_nonce' );

			$existing_settings = kojaqom_get_site_settings();

			$resolve_secret = static function ( string $field, string $clear_field ) use ( $existing_settings ): string {
				if ( ! empty( $_POST[ $clear_field ] ) ) {
					return '';
				}
				$incoming = sanitize_text_field( wp_unslash( $_POST[ $field ] ?? '' ) );
				if ( '' !== $incoming ) {
					return function_exists( 'kojaqom_encrypt_secret' ) ? kojaqom_encrypt_secret( $incoming ) : $incoming;
				}
				$existing = (string) ( $existing_settings[ $field ] ?? '' );
				if ( '' !== $existing && function_exists( 'kojaqom_encrypt_secret' ) && 0 !== strpos( $existing, 'enc:v1:' ) ) {
					return kojaqom_encrypt_secret( $existing );
				}
				return $existing;
			};

			$default_gw = sanitize_key( wp_unslash( $_POST['default_payment_gateway'] ?? 'zarinpal' ) );
			if ( ! in_array( $default_gw, array( 'zarinpal', 'zibal' ), true ) ) {
				$default_gw = 'zarinpal';
			}

			$sms_provider = sanitize_key( wp_unslash( $_POST['sms_provider'] ?? '' ) );
			if ( ! in_array( $sms_provider, array( '', 'melipayamak', 'kavenegar' ), true ) ) {
				$sms_provider = '';
			}

			$raw_webhook = trim( (string) esc_url_raw( wp_unslash( $_POST['crm_webhook_url'] ?? '' ), array( 'https' ) ) );
			$webhook_warn = '';
			if ( '' !== $raw_webhook ) {
				$wh_parts = wp_parse_url( $raw_webhook );
				if ( empty( $wh_parts['scheme'] ) || 'https' !== strtolower( $wh_parts['scheme'] ) || ! wp_http_validate_url( $raw_webhook ) ) {
					$raw_webhook  = '';
					$webhook_warn = ' (توجه: آدرس وب‌هوک CRM به دلیل عدم استفاده از HTTPS یا اشاره به نشانی غیرمجاز ذخیره نشد.)';
				}
			}

			$updated = array(
				'site_title'              => sanitize_text_field( wp_unslash( $_POST['site_title'] ?? 'کجاقم' ) ),
				'site_tagline'            => sanitize_text_field( wp_unslash( $_POST['site_tagline'] ?? '' ) ),
				'site_description'        => sanitize_textarea_field( wp_unslash( $_POST['site_description'] ?? '' ) ),
				'contact_phone'           => sanitize_text_field( wp_unslash( $_POST['contact_phone'] ?? '' ) ),
				'contact_email'           => sanitize_email( wp_unslash( $_POST['contact_email'] ?? '' ) ),
				'copyright_text'          => sanitize_text_field( wp_unslash( $_POST['copyright_text'] ?? '' ) ),
				'instagram'               => sanitize_text_field( wp_unslash( $_POST['instagram'] ?? '' ) ),
				'telegram'                => sanitize_text_field( wp_unslash( $_POST['telegram'] ?? '' ) ),
				'eitaa'                   => sanitize_text_field( wp_unslash( $_POST['eitaa'] ?? '' ) ),
				'bale'                    => sanitize_text_field( wp_unslash( $_POST['bale'] ?? '' ) ),
				'enable_submissions'      => ! empty( $_POST['enable_submissions'] ) ? 1 : 0,
				'crm_webhook_url'         => $raw_webhook,
				'crm_webhook_secret'      => $resolve_secret( 'crm_webhook_secret', 'clear_crm_webhook_secret' ),
				'trusted_proxy_headers'   => ! empty( $_POST['trusted_proxy_headers'] ) ? 1 : 0,
				'default_payment_gateway' => $default_gw,
				'zarinpal_enabled'        => ! empty( $_POST['zarinpal_enabled'] ) ? 1 : 0,
				'zarinpal_merchant_id'    => $resolve_secret( 'zarinpal_merchant_id', 'clear_zarinpal_merchant_id' ),
				'zarinpal_sandbox'        => ! empty( $_POST['zarinpal_sandbox'] ) ? 1 : 0,
				'zibal_enabled'           => ! empty( $_POST['zibal_enabled'] ) ? 1 : 0,
				'zibal_merchant'          => $resolve_secret( 'zibal_merchant', 'clear_zibal_merchant' ),
				'zibal_sandbox'           => ! empty( $_POST['zibal_sandbox'] ) ? 1 : 0,
				'featured_plan_price'        => max( 10000, absint( $_POST['featured_plan_price'] ?? 950000 ) ),
				'vip_plan_price'             => max( 10000, absint( $_POST['vip_plan_price'] ?? 2400000 ) ),
				'online_featured_plan_price' => max( 10000, absint( $_POST['online_featured_plan_price'] ?? 650000 ) ),
				'online_vip_plan_price'      => max( 10000, absint( $_POST['online_vip_plan_price'] ?? 1650000 ) ),
				'sms_provider'            => $sms_provider,
				'sms_admin_phone'         => sanitize_text_field( wp_unslash( $_POST['sms_admin_phone'] ?? '' ) ),
				'sms_events_lead'         => ! empty( $_POST['sms_events_lead'] ) ? 1 : 0,
				'sms_events_ticket'       => ! empty( $_POST['sms_events_ticket'] ) ? 1 : 0,
				'sms_events_payment'      => ! empty( $_POST['sms_events_payment'] ) ? 1 : 0,
				'sms_events_expiry'       => ! empty( $_POST['sms_events_expiry'] ) ? 1 : 0,
				'kavenegar_api_key'           => $resolve_secret( 'kavenegar_api_key', 'clear_kavenegar_api_key' ),
				'kavenegar_sender'            => sanitize_text_field( wp_unslash( $_POST['kavenegar_sender'] ?? '' ) ),
				'kavenegar_template'          => sanitize_text_field( wp_unslash( $_POST['kavenegar_template'] ?? '' ) ),
				'kavenegar_template_otp'      => sanitize_text_field( wp_unslash( $_POST['kavenegar_template_otp'] ?? '' ) ),
				'kavenegar_template_payment'  => sanitize_text_field( wp_unslash( $_POST['kavenegar_template_payment'] ?? '' ) ),
				'kavenegar_template_ticket'   => sanitize_text_field( wp_unslash( $_POST['kavenegar_template_ticket'] ?? '' ) ),
				'kavenegar_template_lead'     => sanitize_text_field( wp_unslash( $_POST['kavenegar_template_lead'] ?? '' ) ),
				'kavenegar_template_expiry'   => sanitize_text_field( wp_unslash( $_POST['kavenegar_template_expiry'] ?? '' ) ),
				'melipayamak_username'        => sanitize_text_field( wp_unslash( $_POST['melipayamak_username'] ?? '' ) ),
				'melipayamak_password'        => $resolve_secret( 'melipayamak_password', 'clear_melipayamak_password' ),
				'melipayamak_from'            => sanitize_text_field( wp_unslash( $_POST['melipayamak_from'] ?? '' ) ),
				'melipayamak_body_id'         => preg_replace( '/[^0-9]/', '', sanitize_text_field( wp_unslash( $_POST['melipayamak_body_id'] ?? '' ) ) ),
				'melipayamak_body_id_otp'     => preg_replace( '/[^0-9]/', '', sanitize_text_field( wp_unslash( $_POST['melipayamak_body_id_otp'] ?? '' ) ) ),
				'melipayamak_body_id_payment' => preg_replace( '/[^0-9]/', '', sanitize_text_field( wp_unslash( $_POST['melipayamak_body_id_payment'] ?? '' ) ) ),
				'melipayamak_body_id_ticket'  => preg_replace( '/[^0-9]/', '', sanitize_text_field( wp_unslash( $_POST['melipayamak_body_id_ticket'] ?? '' ) ) ),
				'melipayamak_body_id_lead'    => preg_replace( '/[^0-9]/', '', sanitize_text_field( wp_unslash( $_POST['melipayamak_body_id_lead'] ?? '' ) ) ),
				'melipayamak_body_id_expiry'  => preg_replace( '/[^0-9]/', '', sanitize_text_field( wp_unslash( $_POST['melipayamak_body_id_expiry'] ?? '' ) ) ),
				'turnstile_site_key'          => sanitize_text_field( wp_unslash( $_POST['turnstile_site_key'] ?? '' ) ),
				'turnstile_secret_key'        => $resolve_secret( 'turnstile_secret_key', 'clear_turnstile_secret_key' ),
				'jwt_auth_enabled'            => ! empty( $_POST['jwt_auth_enabled'] ) ? 1 : 0,
				'jwt_access_ttl_minutes'      => max( 5, min( 1440, absint( $_POST['jwt_access_ttl_minutes'] ?? 60 ) ) ),
				'jwt_refresh_ttl_days'        => max( 1, min( 90, absint( $_POST['jwt_refresh_ttl_days'] ?? 14 ) ) ),
				'jwt_cors_origins'            => implode(
					"\n",
					array_values(
						array_unique(
							array_filter(
								array_map(
									static function ( $line ): string {
										$u = trim( (string) $line );
										if ( '' === $u || '*' === $u ) {
											return '';
										}
										$p = wp_parse_url( $u );
										if ( ! is_array( $p ) || empty( $p['scheme'] ) || empty( $p['host'] ) ) {
											return '';
										}
										$sch = strtolower( (string) $p['scheme'] );
										if ( ! in_array( $sch, array( 'http', 'https' ), true ) ) {
											return '';
										}
										$port = ! empty( $p['port'] ) ? ':' . (int) $p['port'] : '';
										return $sch . '://' . strtolower( (string) $p['host'] ) . $port;
									},
									preg_split( '/[\r\n,]+/', (string) wp_unslash( $_POST['jwt_cors_origins'] ?? '' ) ) ?: array()
								)
							)
						)
					)
				),
			);

			update_option( 'kojaqom_site_settings', $updated );
			if ( isset( $_POST['plan_entitlements'] ) && is_array( $_POST['plan_entitlements'] ) && function_exists( 'kojaqom_sanitize_plan_entitlements' ) ) {
				$clean_ent = kojaqom_sanitize_plan_entitlements( wp_unslash( $_POST['plan_entitlements'] ) );
				update_option( 'kojaqom_plan_entitlements', $clean_ent );
			}
			update_option( 'kojaqom_delete_data_on_uninstall', ! empty( $_POST['delete_data_on_uninstall'] ) ? 1 : 0 );
			if ( function_exists( 'kojaqom_log_system_event' ) ) {
				kojaqom_log_system_event(
					array(
						'log_type'  => 'audit',
						'event_key' => 'settings.saved',
						'status'    => 'ok',
						'summary'   => 'ذخیره تنظیمات سایت، ماتریس پلن‌ها/تیک‌ها، درگاه‌های پرداخت و سامانه پیامکی.',
					)
				);
			}
			set_transient( 'kojaqom_admin_notice', 'تنظیمات عمومی، ماتریس دسترسی/مدت/تیک‌های پلن‌ها، درگاه‌های پرداخت و سامانه پیامکی ذخیره شد.' . $webhook_warn, 30 );
			wp_safe_redirect( admin_url( 'admin.php?page=kojaqom-crm-settings' ) );
			exit;
		}

		// 2b. Send Test SMS via configured Melipayamak / Kavenegar gateway (supports Lookup / BaseServiceNumber templates).
		if ( 'test_sms' === $action ) {
			if ( ! current_user_can( 'kojaqom_manage_settings' ) ) {
				wp_die( 'دسترسی غیرمجاز' );
			}
			check_admin_referer( 'kojaqom_test_sms_nonce' );
			$test_phone = sanitize_text_field( wp_unslash( $_POST['test_sms_phone'] ?? '' ) );
			$test_event = sanitize_text_field( wp_unslash( $_POST['test_sms_event'] ?? 'test_sms' ) );
			$allowed_test_events = array( 'test_sms', 'auth.otp', 'payment.verified', 'ticket.owner_reply', 'lead.published', 'plan.expiring_soon' );
			if ( ! in_array( $test_event, $allowed_test_events, true ) ) {
				$test_event = 'test_sms';
			}
			$cfg      = kojaqom_get_site_settings();
			$provider = (string) ( $cfg['sms_provider'] ?? '' );
			$pattern  = function_exists( 'kojaqom_resolve_sms_pattern' )
				? kojaqom_resolve_sms_pattern( $provider, $test_event, $cfg )
				: '';
			$test_ctx = array( 'event' => $test_event );
			if ( '' !== $pattern ) {
				$sample_tokens = array(
					'auth.otp'           => array( '123456' ),
					'payment.verified'   => array( '987654321', 'VIP' ),
					'ticket.owner_reply' => array( '101' ),
					'lead.published'     => array( 'کافه-نمونه-قم' ),
					'plan.expiring_soon' => array( 'VIP', '1405/01/15' ),
				);
				$test_ctx['tokens'] = $sample_tokens[ $test_event ] ?? array( 'کجاقم', 'آزمایشی' );
			}
			$res = function_exists( 'kojaqom_send_sms' )
				? kojaqom_send_sms( $test_phone, 'پیامک آزمایشی سامانه کجاقم با موفقیت ارسال شد.', $test_ctx )
				: array( 'ok' => false, 'error' => 'ماژول پیامک در دسترس نیست.' );
			if ( ! empty( $res['ok'] ) ) {
				$msg = sprintf( 'پیامک آزمایشی با موفقیت از طریق %s ارسال شد.', 'kavenegar' === ( $res['provider'] ?? '' ) ? 'کاوه‌نگار' : 'ملی‌پیامک' );
				if ( ! empty( $res['message_id'] ) ) {
					$msg .= ' (شناسه: ' . sanitize_text_field( (string) $res['message_id'] ) . ')';
				}
				set_transient( 'kojaqom_admin_notice', $msg, 30 );
			} else {
				set_transient( 'kojaqom_admin_notice', 'خطا در ارسال پیامک آزمایشی: ' . (string) ( $res['error'] ?? 'نامشخص' ), 30 );
			}
			wp_safe_redirect( admin_url( 'admin.php?page=kojaqom-crm-settings' ) );
			exit;
		}

		// 2b2. Rotate JWT Signing Secret (immediately invalidates all issued Bearer/Refresh tokens).
		if ( 'rotate_jwt_secret' === $action ) {
			if ( ! current_user_can( 'kojaqom_manage_settings' ) ) {
				wp_die( 'دسترسی غیرمجاز' );
			}
			check_admin_referer( 'kojaqom_rotate_jwt_nonce' );
			if ( function_exists( 'kojaqom_jwt_rotate_secret' ) ) {
				kojaqom_jwt_rotate_secret( true );
				set_transient( 'kojaqom_admin_notice', 'کلید امضای JWT با موفقیت چرخش داده شد. تمامی توکن‌های صادرشده قبلی فوراً باطل شدند.', 30 );
			}
			wp_safe_redirect( admin_url( 'admin.php?page=kojaqom-crm-settings' ) );
			exit;
		}

		// 2c. Main Admin Only: Save Role Capabilities Matrix.
		if ( 'save_role_caps' === $action ) {
			if ( ! function_exists( 'kojaqom_is_main_admin' ) || ! kojaqom_is_main_admin() ) {
				wp_die( 'فقط ادمین اصلی سایت مجاز به ویرایش سطوح دسترسی است.' );
			}
			check_admin_referer( 'kojaqom_save_role_caps_nonce' );

			$editable_roles = kojaqom_get_editable_roles_list();
			$editable_caps  = array_keys( kojaqom_get_editable_capabilities() );
			$posted_matrix  = isset( $_POST['role_caps'] ) && is_array( $_POST['role_caps'] ) ? wp_unslash( $_POST['role_caps'] ) : array();

			foreach ( array_keys( $editable_roles ) as $role_slug ) {
				if ( 'administrator' === $role_slug ) {
					continue;
				}
				$role_obj = get_role( $role_slug );
				if ( ! ( $role_obj instanceof WP_Role ) ) {
					continue;
				}
				$submitted_for_role = isset( $posted_matrix[ $role_slug ] ) && is_array( $posted_matrix[ $role_slug ] )
					? $posted_matrix[ $role_slug ]
					: array();
				foreach ( $editable_caps as $cap ) {
					if ( ! empty( $submitted_for_role[ $cap ] ) ) {
						$role_obj->add_cap( $cap, true );
					} else {
						$role_obj->remove_cap( $cap );
					}
				}
			}

			update_option( 'kojaqom_custom_roles_saved', 1 );
			if ( function_exists( 'kojaqom_log_system_event' ) ) {
				kojaqom_log_system_event(
					array(
						'log_type'  => 'audit',
						'event_key' => 'rbac.roles_saved',
						'status'    => 'ok',
						'summary'   => 'بروزرسانی ماتریس سطوح دسترسی نقش‌ها توسط ادمین اصلی.',
					)
				);
			}
			set_transient( 'kojaqom_admin_notice', 'ماتریس سطوح دسترسی نقش‌ها با موفقیت ذخیره شد.', 30 );
			wp_safe_redirect( admin_url( 'admin.php?page=kojaqom-crm-permissions&tab=roles' ) );
			exit;
		}

		// 2d. Main Admin Only: Reset KojaQom Roles to Factory Defaults.
		if ( 'reset_role_caps' === $action ) {
			if ( ! function_exists( 'kojaqom_is_main_admin' ) || ! kojaqom_is_main_admin() ) {
				wp_die( 'فقط ادمین اصلی سایت مجاز به بازنشانی سطوح دسترسی است.' );
			}
			check_admin_referer( 'kojaqom_reset_role_caps_nonce' );
			kojaqom_core_register_roles( true );
			if ( function_exists( 'kojaqom_log_system_event' ) ) {
				kojaqom_log_system_event(
					array(
						'log_type'  => 'audit',
						'event_key' => 'rbac.roles_reset',
						'status'    => 'info',
						'summary'   => 'بازنشانی ۵ نقش اختصاصی کجاقم به تنظیمات پیش‌فرض.',
					)
				);
			}
			set_transient( 'kojaqom_admin_notice', 'سطوح دسترسی ۵ نقش اختصاصی کجاقم به حالت پیش‌فرض بازنشانی شد.', 30 );
			wp_safe_redirect( admin_url( 'admin.php?page=kojaqom-crm-permissions&tab=roles' ) );
			exit;
		}

		// 2e. Main Admin Only: Update Individual User Role & Per-User Capability Overrides.
		if ( 'update_user_permissions' === $action ) {
			if ( ! function_exists( 'kojaqom_is_main_admin' ) || ! kojaqom_is_main_admin() ) {
				wp_die( 'فقط ادمین اصلی سایت مجاز به ویرایش سطح دسترسی افراد است.' );
			}
			check_admin_referer( 'kojaqom_update_user_perms_nonce' );

			$target_uid = absint( $_POST['target_user_id'] ?? 0 );
			$return_s   = sanitize_text_field( wp_unslash( $_POST['return_s'] ?? '' ) );
			$return_r   = sanitize_key( wp_unslash( $_POST['return_role'] ?? '' ) );
			$return_p   = max( 1, absint( $_POST['return_paged'] ?? 1 ) );
			$back_url   = add_query_arg(
				array(
					'page'  => 'kojaqom-crm-permissions',
					'tab'   => 'users',
					's'     => $return_s,
					'role'  => $return_r,
					'paged' => $return_p,
				),
				admin_url( 'admin.php' )
			);

			if ( $target_uid <= 0 || $target_uid === get_current_user_id() ) {
				set_transient( 'kojaqom_admin_notice', 'امکان تغییر سطح دسترسی حساب ادمین اصلی فعلی برای جلوگیری از قفل شدن وجود ندارد.', 30 );
				wp_safe_redirect( $back_url );
				exit;
			}

			$target_user = get_userdata( $target_uid );
			if ( ! ( $target_user instanceof WP_User ) ) {
				set_transient( 'kojaqom_admin_notice', 'کاربر انتخاب‌شده یافت نشد.', 30 );
				wp_safe_redirect( $back_url );
				exit;
			}

			$new_role      = sanitize_key( wp_unslash( $_POST['user_role'] ?? '' ) );
			$all_wp_roles  = function_exists( 'wp_roles' ) ? array_keys( (array) wp_roles()->role_names ) : array();
			if ( '' !== $new_role && in_array( $new_role, $all_wp_roles, true ) ) {
				$target_user->set_role( $new_role );
			}

			$editable_caps = array_keys( kojaqom_get_editable_capabilities() );
			$posted_caps   = isset( $_POST['user_caps'] ) && is_array( $_POST['user_caps'] ) ? wp_unslash( $_POST['user_caps'] ) : array();
			foreach ( $editable_caps as $cap ) {
				$mode = isset( $posted_caps[ $cap ] ) ? sanitize_key( (string) $posted_caps[ $cap ] ) : 'inherit';
				if ( 'allow' === $mode ) {
					$target_user->add_cap( $cap, true );
				} elseif ( 'deny' === $mode ) {
					$target_user->add_cap( $cap, false );
				} else {
					$target_user->remove_cap( $cap );
				}
			}

			if ( function_exists( 'kojaqom_log_system_event' ) ) {
				kojaqom_log_system_event(
					array(
						'log_type'  => 'audit',
						'event_key' => 'rbac.user_updated',
						'status'    => 'ok',
						'ref_id'    => (string) $target_uid,
						'recipient' => (string) $target_user->user_login,
						'summary'   => sprintf( 'تغییر نقش/دسترسی کاربر «%s» (#%d) به نقش %s.', $target_user->display_name, $target_uid, $new_role ?: 'بدون تغییر' ),
					)
				);
			}
			set_transient( 'kojaqom_admin_notice', sprintf( 'سطح دسترسی و مجوزهای اختصاصی «%s» با موفقیت ذخیره شد.', $target_user->display_name ), 30 );
			wp_safe_redirect( $back_url );
			exit;
		}

		// 3. Save Homepage 10-Section Layout.
		if ( 'save_homepage_layout' === $action ) {
			if ( ! current_user_can( 'kojaqom_manage_settings' ) ) {
				wp_die( 'دسترسی غیرمجاز' );
			}
			check_admin_referer( 'kojaqom_save_layout_nonce' );

			$defaults = kojaqom_get_default_homepage_sections();
			$new_cfg  = array();
			foreach ( $defaults as $sec ) {
				$k         = $sec['key'];
				$new_cfg[] = array(
					'key'      => $k,
					'title'    => sanitize_text_field( wp_unslash( $_POST['sec_title'][ $k ] ?? $sec['title'] ) ),
					'subtitle' => sanitize_text_field( wp_unslash( $_POST['sec_subtitle'][ $k ] ?? $sec['subtitle'] ) ),
					'enabled'  => ! empty( $_POST['sec_enabled'][ $k ] ),
					'order'    => max( 1, min( 20, absint( $_POST['sec_order'][ $k ] ?? $sec['order'] ) ) ),
					'limit'    => max( 1, min( 24, absint( $_POST['sec_limit'][ $k ] ?? $sec['limit'] ) ) ),
				);
			}
			update_option( 'kojaqom_homepage_sections', $new_cfg );
			set_transient( 'kojaqom_admin_notice', 'چیدمان ۱۰ بخش صفحه نخست ذخیره شد.', 30 );
			wp_safe_redirect( admin_url( 'admin.php?page=kojaqom-crm-settings' ) );
			exit;
		}

		// 4. Update Lead Full Details (stage, priority, estimated_value, assignee, next_followup, rejection_reason).
		if ( 'update_lead_details' === $action ) {
			if ( ! current_user_can( 'kojaqom_manage_leads' ) ) {
				wp_die( 'دسترسی غیرمجاز' );
			}
			check_admin_referer( 'kojaqom_lead_details_nonce' );
			$lead_id = absint( $_POST['lead_id'] ?? 0 );
			$stage   = sanitize_key( wp_unslash( $_POST['crm_stage'] ?? 'new_lead' ) );
			$allowed = array( 'new_lead', 'contacted', 'awaiting_docs', 'published_free', 'upsell_pitched', 'active_vip', 'rejected' );
			if ( $lead_id > 0 && in_array( $stage, $allowed, true ) ) {
				$status   = 'rejected' === $stage ? 'rejected' : ( in_array( $stage, array( 'published_free', 'active_vip' ), true ) ? 'approved' : 'pending' );
				$followup = sanitize_text_field( wp_unslash( $_POST['next_followup'] ?? '' ) );
				$followup = preg_match( '/^\d{4}-\d{2}-\d{2}$/', $followup ) ? $followup : null;
				$wpdb->update(
					$t['leads'],
					array(
						'crm_stage'        => $stage,
						'status'           => $status,
						'priority_score'   => max( 0, min( 100, absint( $_POST['priority_score'] ?? 50 ) ) ),
						'estimated_value'  => absint( $_POST['estimated_value'] ?? 0 ),
						'assigned_to'      => sanitize_text_field( wp_unslash( $_POST['assigned_to'] ?? '' ) ),
						'next_followup'    => $followup,
						'rejection_reason' => sanitize_text_field( wp_unslash( $_POST['rejection_reason'] ?? '' ) ),
						'updated_at'       => current_time( 'mysql' ),
					),
					array( 'id' => $lead_id ),
					array( '%s', '%s', '%d', '%d', '%s', '%s', '%s', '%s' ),
					array( '%d' )
				);
				set_transient( 'kojaqom_admin_notice', 'اطلاعات و مرحله سرنخ با موفقیت ذخیره شد.', 30 );
			}
			wp_safe_redirect( admin_url( 'admin.php?page=kojaqom-crm-leads' ) );
			exit;
		}

		// 4b. Delete Lead.
		if ( 'delete_lead' === $action ) {
			if ( ! current_user_can( 'kojaqom_manage_leads' ) ) {
				wp_die( 'دسترسی غیرمجاز' );
			}
			check_admin_referer( 'kojaqom_delete_lead_nonce' );
			$lead_id = absint( $_POST['lead_id'] ?? 0 );
			if ( $lead_id > 0 ) {
				$wpdb->delete( $t['leads'], array( 'id' => $lead_id ), array( '%d' ) );
				if ( function_exists( 'kojaqom_log_system_event' ) ) {
					kojaqom_log_system_event(
						array(
							'log_type'  => 'audit',
							'event_key' => 'lead.deleted',
							'status'    => 'info',
							'ref_id'    => (string) $lead_id,
							'summary'   => sprintf( 'حذف سرنخ CRM #%d.', $lead_id ),
						)
					);
				}
				set_transient( 'kojaqom_admin_notice', 'سرنخ مورد نظر حذف شد.', 30 );
			}
			wp_safe_redirect( admin_url( 'admin.php?page=kojaqom-crm-leads' ) );
			exit;
		}

		// 4c. Bulk Lead Operations.
		if ( 'bulk_leads' === $action ) {
			if ( ! current_user_can( 'kojaqom_manage_leads' ) ) {
				wp_die( 'دسترسی غیرمجاز' );
			}
			check_admin_referer( 'kojaqom_bulk_leads_nonce' );
			$bulk_op  = sanitize_key( wp_unslash( $_POST['bulk_op'] ?? '' ) );
			$raw_ids  = isset( $_POST['lead_ids'] ) && is_array( $_POST['lead_ids'] ) ? $_POST['lead_ids'] : array();
			$lead_ids = array_values( array_unique( array_filter( array_map( 'absint', $raw_ids ) ) ) );
			if ( ! empty( $lead_ids ) && in_array( $bulk_op, array( 'set_contacted', 'set_rejected', 'delete_selected' ), true ) ) {
				$ph = implode( ',', array_fill( 0, count( $lead_ids ), '%d' ) );
				if ( 'delete_selected' === $bulk_op ) {
					$wpdb->query( $wpdb->prepare( "DELETE FROM {$t['leads']} WHERE id IN ({$ph})", ...$lead_ids ) );
					$notice = sprintf( '%d سرنخ انتخاب‌شده حذف شد.', count( $lead_ids ) );
				} elseif ( 'set_contacted' === $bulk_op ) {
					$args = array_merge( array( 'contacted', current_time( 'mysql' ) ), $lead_ids );
					$wpdb->query( $wpdb->prepare( "UPDATE {$t['leads']} SET crm_stage = %s, updated_at = %s WHERE id IN ({$ph})", ...$args ) );
					$notice = sprintf( 'مرحله %d سرنخ به «تماس گرفته شد» تغییر یافت.', count( $lead_ids ) );
				} else {
					$args = array_merge( array( 'rejected', 'rejected', current_time( 'mysql' ) ), $lead_ids );
					$wpdb->query( $wpdb->prepare( "UPDATE {$t['leads']} SET status = %s, crm_stage = %s, updated_at = %s WHERE id IN ({$ph})", ...$args ) );
					$notice = sprintf( '%d سرنخ انتخاب‌شده به وضعیت «رد شده» منتقل شد.', count( $lead_ids ) );
				}
				if ( function_exists( 'kojaqom_log_system_event' ) ) {
					kojaqom_log_system_event(
						array(
							'log_type'  => 'audit',
							'event_key' => 'lead.bulk_' . $bulk_op,
							'status'    => 'info',
							'summary'   => $notice,
						)
					);
				}
				set_transient( 'kojaqom_admin_notice', $notice, 30 );
			}
			wp_safe_redirect( admin_url( 'admin.php?page=kojaqom-crm-leads' ) );
			exit;
		}

		// 5. Convert Lead to Published Place + Owner.
		if ( 'convert_lead' === $action ) {
			if ( ! current_user_can( 'kojaqom_manage_leads' ) ) {
				wp_die( 'دسترسی غیرمجاز' );
			}
			check_admin_referer( 'kojaqom_convert_lead_nonce' );
			$lead_id = absint( $_POST['lead_id'] ?? 0 );
			$lead    = $lead_id > 0 ? $wpdb->get_row( $wpdb->prepare( "SELECT * FROM {$t['leads']} WHERE id = %d", $lead_id ) ) : null;
			if ( $lead && empty( $lead->created_place_id ) ) {
				$lead_norm_phone = function_exists( 'kojaqom_normalize_iran_mobile' ) ? kojaqom_normalize_iran_mobile( (string) $lead->phone ) : '';
				$store_phone     = '' !== $lead_norm_phone ? $lead_norm_phone : (string) $lead->phone;
				$owner_row       = $wpdb->get_row( $wpdb->prepare( "SELECT * FROM {$t['owners']} WHERE phone = %s OR phone = %s LIMIT 1", $store_phone, (string) $lead->phone ) );
				if ( ! $owner_row && '' !== $lead_norm_phone ) {
					$all_owners = $wpdb->get_results( "SELECT * FROM {$t['owners']} WHERE phone <> ''" );
					foreach ( (array) $all_owners as $cand_o ) {
						if ( kojaqom_normalize_iran_mobile( (string) $cand_o->phone ) === $lead_norm_phone ) {
							$owner_row = $cand_o;
							break;
						}
					}
				}
				$owner_id = $owner_row ? (int) $owner_row->id : 0;
				if ( ! $owner_id ) {
					$wpdb->insert(
						$t['owners'],
						array(
							'name'           => $lead->owner_name,
							'phone'          => $store_phone,
							'brand_name'     => $lead->business_name,
							'verified'       => 1,
							'plan_type'      => 'free',
							'portal_enabled' => 1,
							'created_at'     => current_time( 'mysql' ),
							'updated_at'     => current_time( 'mysql' ),
						),
						array( '%s', '%s', '%s', '%d', '%s', '%d', '%s', '%s' )
					);
					$owner_id  = (int) $wpdb->insert_id;
					$owner_row = $wpdb->get_row( $wpdb->prepare( "SELECT * FROM {$t['owners']} WHERE id = %d", $owner_id ) );
				}

				// Auto-provision a WordPress portal account with role `kojaqom_business_owner` when missing.
				$created_username = '';
				if ( $owner_row && empty( $owner_row->wp_user_id ) ) {
					$prov             = kojaqom_provision_owner_wp_user( $owner_id, (string) ( $lead->owner_name ?: $lead->business_name ), (string) $lead->phone, (string) ( $owner_row->email ?? '' ) );
					$created_username = $prov['username'];
				}

				$pid = wp_insert_post(
					array(
						'post_type'    => 'kojaqom_place',
						'post_status'  => 'publish',
						'post_title'   => $lead->business_name,
						'post_content' => (string) $lead->description,
						'post_excerpt' => wp_trim_words( (string) $lead->description, 22 ),
					)
				);
				if ( ! is_wp_error( $pid ) && $pid ) {
					if ( ! empty( $lead->category_slug ) ) {
						wp_set_object_terms( $pid, array( $lead->category_slug ), 'place_category' );
					}
					if ( ! empty( $lead->neighborhood_slug ) ) {
						wp_set_object_terms( $pid, array( $lead->neighborhood_slug ), 'place_neighborhood' );
					}
					update_post_meta( $pid, '_kojaqom_place_type', $lead->place_type ?: 'business' );
					update_post_meta( $pid, '_kojaqom_owner_id', $owner_id );
					update_post_meta( $pid, '_kojaqom_address', $lead->address );
					update_post_meta( $pid, '_kojaqom_phone', $lead->phone );
					if ( ! empty( $lead->website ) ) {
						update_post_meta( $pid, '_kojaqom_website', esc_url_raw( (string) $lead->website, array( 'http', 'https' ) ) );
					}
					if ( ! empty( $lead->instagram ) ) {
						update_post_meta( $pid, '_kojaqom_instagram', sanitize_text_field( (string) $lead->instagram ) );
					}
					if ( ! empty( $lead->eitaa ) ) {
						update_post_meta( $pid, '_kojaqom_eitaa', sanitize_text_field( (string) $lead->eitaa ) );
					}
					if ( ! empty( $lead->telegram ) ) {
						update_post_meta( $pid, '_kojaqom_telegram', sanitize_text_field( (string) $lead->telegram ) );
					}
					if ( ! empty( $lead->delivery_scope ) ) {
						update_post_meta( $pid, '_kojaqom_delivery_scope', sanitize_key( (string) $lead->delivery_scope ) );
					}
					$lead_is_online  = ( 'online_business' === (string) ( $lead->place_type ?: 'business' ) );
					$lead_addr_clean = trim( (string) $lead->address );
					$lead_has_phys   = $lead_is_online
						&& '' !== $lead_addr_clean
						&& 'فعالیت آنلاین در شهر قم' !== $lead_addr_clean
						&& ! empty( $lead->lat )
						&& ! empty( $lead->lng );
					update_post_meta( $pid, '_kojaqom_has_physical_address', $lead_has_phys ? '1' : '0' );
					update_post_meta( $pid, '_kojaqom_lat', $lead->lat ?: 34.6416 );
					update_post_meta( $pid, '_kojaqom_lng', $lead->lng ?: 50.8789 );
					update_post_meta( $pid, '_kojaqom_is_featured', '0' );
					update_post_meta( $pid, '_kojaqom_is_promoted', '0' );
					update_post_meta( $pid, '_kojaqom_rating', '0' );
					kojaqom_sync_place_geo_row( (int) $pid );

					$wpdb->update(
						$t['leads'],
						array( 'status' => 'approved', 'crm_stage' => 'published_free', 'owner_id' => $owner_id, 'created_place_id' => $pid, 'updated_at' => current_time( 'mysql' ) ),
						array( 'id' => $lead_id ),
						array( '%s', '%s', '%d', '%d', '%s' ),
						array( '%d' )
					);
					$owner_row = $wpdb->get_row( $wpdb->prepare( "SELECT * FROM {$t['owners']} WHERE id = %d", $owner_id ) );
					if ( $owner_row && function_exists( 'kojaqom_notify_lead_published' ) ) {
						kojaqom_notify_lead_published( $owner_row, (int) $pid );
					}
					$notice = 'سرنخ با موفقیت به صفحه مکان منتشرشده و پرونده مالک تبدیل شد.';
					if ( '' !== $created_username ) {
						$notice .= ' نام کاربری پرتال ساخته‌شده: ' . $created_username;
					}
					set_transient( 'kojaqom_admin_notice', $notice, 30 );
				}
			}
			wp_safe_redirect( admin_url( 'admin.php?page=kojaqom-crm-leads' ) );
			exit;
		}

		// 6. Create Business Owner (with optional automatic WP portal user provisioning).
		if ( 'create_owner' === $action ) {
			if ( ! current_user_can( 'kojaqom_manage_owners' ) ) {
				wp_die( 'دسترسی غیرمجاز' );
			}
			check_admin_referer( 'kojaqom_create_owner_nonce' );
			$name  = sanitize_text_field( wp_unslash( $_POST['name'] ?? '' ) );
			$phone = sanitize_text_field( wp_unslash( $_POST['phone'] ?? '' ) );
			$email = sanitize_email( wp_unslash( $_POST['email'] ?? '' ) );
			if ( '' !== $name && '' !== $phone ) {
				$plan       = sanitize_key( wp_unslash( $_POST['plan_type'] ?? 'free' ) );
				$safe_plan  = in_array( $plan, array( 'free', 'featured', 'vip' ), true ) ? $plan : 'free';
				$exp        = sanitize_text_field( wp_unslash( $_POST['plan_expires_at'] ?? '' ) );
				$exp        = preg_match( '/^\d{4}-\d{2}-\d{2}$/', $exp ) ? $exp . ' 23:59:59' : null;
				$wp_user_id = absint( $_POST['wp_user_id'] ?? 0 );
				$wpdb->insert(
					$t['owners'],
					array(
						'wp_user_id'      => $wp_user_id ?: null,
						'name'            => $name,
						'phone'           => $phone,
						'email'           => $email,
						'brand_name'      => sanitize_text_field( wp_unslash( $_POST['brand_name'] ?? '' ) ),
						'verified'        => ! empty( $_POST['verified'] ) ? 1 : 0,
						'plan_type'       => $safe_plan,
						'plan_expires_at' => $exp,
						'portal_enabled'  => 1,
						'created_at'      => current_time( 'mysql' ),
						'updated_at'      => current_time( 'mysql' ),
					),
					array( '%d', '%s', '%s', '%s', '%s', '%d', '%s', '%s', '%d', '%s', '%s' )
				);
				$new_oid = (int) $wpdb->insert_id;
				$notice  = 'پرونده صاحب کسب‌وکار جدید ایجاد شد.';
				if ( $new_oid > 0 && 0 === $wp_user_id && ! empty( $_POST['auto_create_wp_user'] ) ) {
					$prov = kojaqom_provision_owner_wp_user( $new_oid, $name, $phone, $email );
					if ( '' !== $prov['username'] ) {
						$notice .= ' نام کاربری پرتال ساخته‌شده: ' . $prov['username'];
					}
				}
				set_transient( 'kojaqom_admin_notice', $notice, 30 );
			}
			wp_safe_redirect( admin_url( 'admin.php?page=kojaqom-crm-owners' ) );
			exit;
		}

		// 6b. Update Business Owner (full CRM edit + immediate Place Featured/VIP sync).
		if ( 'update_owner' === $action ) {
			if ( ! current_user_can( 'kojaqom_manage_owners' ) ) {
				wp_die( 'دسترسی غیرمجاز' );
			}
			check_admin_referer( 'kojaqom_update_owner_nonce' );
			$oid = absint( $_POST['owner_id'] ?? 0 );
			if ( $oid > 0 ) {
				$plan       = sanitize_key( wp_unslash( $_POST['plan_type'] ?? 'free' ) );
				$safe_plan  = in_array( $plan, array( 'free', 'featured', 'vip' ), true ) ? $plan : 'free';
				$exp        = sanitize_text_field( wp_unslash( $_POST['plan_expires_at'] ?? '' ) );
				$exp        = preg_match( '/^\d{4}-\d{2}-\d{2}$/', $exp ) ? $exp . ' 23:59:59' : null;
				$name       = sanitize_text_field( wp_unslash( $_POST['name'] ?? '' ) );
				$brand_name = sanitize_text_field( wp_unslash( $_POST['brand_name'] ?? '' ) );
				$phone      = sanitize_text_field( wp_unslash( $_POST['phone'] ?? '' ) );
				$email      = sanitize_email( wp_unslash( $_POST['email'] ?? '' ) );
				$notes      = sanitize_textarea_field( wp_unslash( $_POST['notes'] ?? '' ) );

				$update_data = array(
					'wp_user_id'      => absint( $_POST['wp_user_id'] ?? 0 ) ?: null,
					'plan_type'       => $safe_plan,
					'plan_expires_at' => $exp,
					'verified'        => ! empty( $_POST['verified'] ) ? 1 : 0,
					'portal_enabled'  => ! empty( $_POST['portal_enabled'] ) ? 1 : 0,
					'brand_name'      => $brand_name,
					'email'           => $email,
					'notes'           => $notes,
					'updated_at'      => current_time( 'mysql' ),
				);
				$update_fmt  = array( '%d', '%s', '%s', '%d', '%d', '%s', '%s', '%s', '%s' );
				if ( '' !== $name ) {
					$update_data['name'] = $name;
					$update_fmt[]        = '%s';
				}
				if ( '' !== $phone ) {
					$update_data['phone'] = $phone;
					$update_fmt[]         = '%s';
				}

				$wpdb->update(
					$t['owners'],
					$update_data,
					array( 'id' => $oid ),
					$update_fmt,
					array( '%d' )
				);
				kojaqom_sync_owner_places_plan( $oid, $safe_plan, $exp );
				set_transient( 'kojaqom_admin_notice', 'اطلاعات صاحب کسب‌وکار و وضعیت نمایش مکان‌های مرتبط بروزرسانی شد.', 30 );
			}
			wp_safe_redirect( admin_url( 'admin.php?page=kojaqom-crm-owners' ) );
			exit;
		}

		// 6b-1. One-click provision/activate WP Business Portal user for an existing Owner.
		if ( 'provision_owner_portal' === $action ) {
			if ( ! current_user_can( 'kojaqom_manage_owners' ) ) {
				wp_die( 'دسترسی غیرمجاز' );
			}
			check_admin_referer( 'kojaqom_provision_owner_portal_nonce' );
			$oid   = absint( $_POST['owner_id'] ?? 0 );
			$owner = $oid > 0 ? $wpdb->get_row( $wpdb->prepare( "SELECT * FROM {$t['owners']} WHERE id = %d", $oid ) ) : null;
			if ( $owner ) {
				$msg = 'پرتال صاحب کسب‌وکار فعال شد.';
				if ( empty( $owner->wp_user_id ) ) {
					$prov = kojaqom_provision_owner_wp_user( $oid, (string) $owner->name, (string) $owner->phone, (string) ( $owner->email ?? '' ) );
					if ( ! empty( $prov['user_id'] ) ) {
						$msg = sprintf( 'حساب کاربری پنل کسب‌وکار با نام کاربری «%s» ساخته و به پرونده #%d متصل شد.', $prov['username'], $oid );
					}
				}
				$wpdb->update(
					$t['owners'],
					array( 'portal_enabled' => 1, 'updated_at' => current_time( 'mysql' ) ),
					array( 'id' => $oid ),
					array( '%d', '%s' ),
					array( '%d' )
				);
				set_transient( 'kojaqom_admin_notice', $msg, 30 );
			}
			wp_safe_redirect( admin_url( 'admin.php?page=kojaqom-crm-owners' ) );
			exit;
		}

		// 6b-1b. Revoke all active JWT API/mobile sessions for a specific business owner.
		if ( 'revoke_owner_jwt' === $action ) {
			if ( ! current_user_can( 'kojaqom_manage_owners' ) ) {
				wp_die( 'دسترسی غیرمجاز' );
			}
			$oid = absint( $_POST['owner_id'] ?? 0 );
			check_admin_referer( 'kojaqom_revoke_owner_jwt_' . $oid );
			$owner = $oid > 0 ? $wpdb->get_row( $wpdb->prepare( "SELECT id, name, wp_user_id FROM {$t['owners']} WHERE id = %d", $oid ) ) : null;
			if ( $owner && ! empty( $owner->wp_user_id ) && function_exists( 'kojaqom_jwt_bump_user_version' ) ) {
				kojaqom_jwt_bump_user_version( (int) $owner->wp_user_id );
				if ( function_exists( 'kojaqom_log_system_event' ) ) {
					kojaqom_log_system_event(
						array(
							'log_type'  => 'audit',
							'event_key' => 'jwt.owner_sessions_revoked',
							'status'    => 'ok',
							'actor_id'  => get_current_user_id(),
							'object_id' => $oid,
							'summary'   => sprintf( 'تمام نشست‌های JWT صاحب کسب‌وکار «%s» (#%d) توسط مدیر باطل شد.', (string) $owner->name, $oid ),
						)
					);
				}
				set_transient( 'kojaqom_admin_notice', sprintf( 'تمام نشست‌های JWT و توکن‌های API برای «%s» باطل شد.', (string) $owner->name ), 30 );
			}
			wp_safe_redirect( admin_url( 'admin.php?page=kojaqom-crm-owners' ) );
			exit;
		}

		// 6b-2. Retroactively attach or detach an existing Place to/from an Owner (with optional instant owner/portal creation).
		if ( 'attach_place_to_owner' === $action ) {
			if ( ! current_user_can( 'kojaqom_manage_owners' ) ) {
				wp_die( 'دسترسی غیرمجاز' );
			}
			check_admin_referer( 'kojaqom_attach_place_nonce' );
			$pid = absint( $_POST['place_id'] ?? 0 );
			$oid = absint( $_POST['owner_id'] ?? 0 );

			if ( $pid > 0 && 'kojaqom_place' === get_post_type( $pid ) ) {
				// Optional quick-create owner when admin attaches an unassigned place to a brand-new business owner.
				$new_name  = sanitize_text_field( wp_unslash( $_POST['new_owner_name'] ?? '' ) );
				$new_phone = sanitize_text_field( wp_unslash( $_POST['new_owner_phone'] ?? '' ) );
				if ( 0 === $oid && '' !== $new_name && '' !== $new_phone ) {
					$norm_ph  = function_exists( 'kojaqom_normalize_iran_mobile' ) ? kojaqom_normalize_iran_mobile( $new_phone ) : '';
					$store_ph = '' !== $norm_ph ? $norm_ph : $new_phone;
					$ex_o     = $wpdb->get_row( $wpdb->prepare( "SELECT * FROM {$t['owners']} WHERE phone = %s OR phone = %s LIMIT 1", $store_ph, $new_phone ) );
					if ( $ex_o ) {
						$oid = (int) $ex_o->id;
						if ( empty( $ex_o->wp_user_id ) ) {
							kojaqom_provision_owner_wp_user( $oid, (string) $ex_o->name, $store_ph, (string) ( $ex_o->email ?? '' ) );
						}
						$wpdb->update( $t['owners'], array( 'portal_enabled' => 1, 'updated_at' => current_time( 'mysql' ) ), array( 'id' => $oid ), array( '%d', '%s' ), array( '%d' ) );
					} else {
						$wpdb->insert(
							$t['owners'],
							array(
								'name'           => $new_name,
								'brand_name'     => get_the_title( $pid ),
								'phone'          => $store_ph,
								'email'          => sanitize_email( wp_unslash( $_POST['new_owner_email'] ?? '' ) ),
								'verified'       => 1,
								'plan_type'      => 'free',
								'portal_enabled' => 1,
								'created_at'     => current_time( 'mysql' ),
								'updated_at'     => current_time( 'mysql' ),
							),
							array( '%s', '%s', '%s', '%s', '%d', '%s', '%d', '%s', '%s' )
						);
						$oid = (int) $wpdb->insert_id;
						if ( $oid > 0 ) {
							kojaqom_provision_owner_wp_user( $oid, $new_name, $store_ph, sanitize_email( wp_unslash( $_POST['new_owner_email'] ?? '' ) ) );
						}
					}
				}

				if ( $oid > 0 ) {
					$owner_row = $wpdb->get_row( $wpdb->prepare( "SELECT * FROM {$t['owners']} WHERE id = %d", $oid ) );
					if ( $owner_row ) {
						if ( empty( $owner_row->wp_user_id ) && ! empty( $_POST['auto_provision_portal'] ) ) {
							kojaqom_provision_owner_wp_user( $oid, (string) $owner_row->name, (string) $owner_row->phone, (string) ( $owner_row->email ?? '' ) );
							$wpdb->update( $t['owners'], array( 'portal_enabled' => 1, 'updated_at' => current_time( 'mysql' ) ), array( 'id' => $oid ), array( '%d', '%s' ), array( '%d' ) );
						}
						update_post_meta( $pid, '_kojaqom_owner_id', $oid );
						kojaqom_sync_place_geo_row( $pid );
						kojaqom_sync_owner_places_plan( $oid, (string) $owner_row->plan_type, $owner_row->plan_expires_at ? (string) $owner_row->plan_expires_at : null );
						set_transient(
							'kojaqom_admin_notice',
							sprintf( 'کسب‌وکار «%s» با موفقیت به پرونده مالک «%s» (#%d) متصل شد و در پنل ایشان قابل مدیریت است.', get_the_title( $pid ), $owner_row->name, $oid ),
							30
						);
					}
				}
			}
			wp_safe_redirect( admin_url( 'admin.php?page=kojaqom-crm-owners' ) );
			exit;
		}

		if ( 'detach_place_from_owner' === $action ) {
			if ( ! current_user_can( 'kojaqom_manage_owners' ) ) {
				wp_die( 'دسترسی غیرمجاز' );
			}
			check_admin_referer( 'kojaqom_detach_place_nonce' );
			$pid = absint( $_POST['place_id'] ?? 0 );
			if ( $pid > 0 && 'kojaqom_place' === get_post_type( $pid ) ) {
				update_post_meta( $pid, '_kojaqom_owner_id', 0 );
				kojaqom_sync_place_geo_row( $pid );
				set_transient( 'kojaqom_admin_notice', sprintf( 'اتصال کسب‌وکار «%s» از پرونده مالک جدا شد.', get_the_title( $pid ) ), 30 );
			}
			wp_safe_redirect( admin_url( 'admin.php?page=kojaqom-crm-owners' ) );
			exit;
		}

		// 6b-3. Block / Unblock Violating Business Owner (locks Business Portal except Tickets + saves confidential admin/operator note).
		if ( 'block_owner' === $action ) {
			if ( ! current_user_can( 'kojaqom_manage_owners' ) ) {
				wp_die( 'دسترسی غیرمجاز' );
			}
			check_admin_referer( 'kojaqom_block_owner_nonce' );
			$oid           = absint( $_POST['owner_id'] ?? 0 );
			$internal_note = sanitize_textarea_field( wp_unslash( $_POST['internal_violation_note'] ?? '' ) );
			$public_notice = sanitize_text_field( wp_unslash( $_POST['public_block_notice'] ?? '' ) );
			if ( $oid > 0 && function_exists( 'kojaqom_sync_owner_block_state' ) ) {
				kojaqom_sync_owner_block_state( $oid, true, $internal_note, $public_notice, true );
				set_transient(
					'kojaqom_admin_notice',
					sprintf( 'کسب‌وکار مالک #%d مسدود (بلاک) شد؛ پنل کسب‌وکار قفل و نمایش عمومی متوقف گردید، بخش تیکت باز ماند و پیام محرمانه برای ادمین‌ها و اپراتورها ذخیره شد.', $oid ),
					30
				);
			}
			$back_tk = absint( $_POST['redirect_ticket_id'] ?? 0 );
			wp_safe_redirect( $back_tk > 0 ? admin_url( 'admin.php?page=kojaqom-crm-tickets&ticket_id=' . $back_tk ) : admin_url( 'admin.php?page=kojaqom-crm-owners' ) );
			exit;
		}

		if ( 'unblock_owner' === $action ) {
			if ( ! current_user_can( 'kojaqom_manage_owners' ) ) {
				wp_die( 'دسترسی غیرمجاز' );
			}
			check_admin_referer( 'kojaqom_unblock_owner_nonce' );
			$oid       = absint( $_POST['owner_id'] ?? 0 );
			$keep_note = ! empty( $_POST['keep_internal_note'] );
			$upd_note  = sanitize_textarea_field( wp_unslash( $_POST['internal_violation_note'] ?? '' ) );
			if ( $oid > 0 && function_exists( 'kojaqom_sync_owner_block_state' ) ) {
				kojaqom_sync_owner_block_state( $oid, false, $upd_note, '', $keep_note );
				set_transient(
					'kojaqom_admin_notice',
					sprintf( 'رفع مسدودیت مالک #%d انجام شد؛ پنل کسب‌وکار و نمایش عمومی کسب‌وکارهای متصل مجدداً فعال شدند.', $oid ),
					30
				);
			}
			$back_tk = absint( $_POST['redirect_ticket_id'] ?? 0 );
			wp_safe_redirect( $back_tk > 0 ? admin_url( 'admin.php?page=kojaqom-crm-tickets&ticket_id=' . $back_tk ) : admin_url( 'admin.php?page=kojaqom-crm-owners' ) );
			exit;
		}

		// 6b-4. Independently hide temporarily or block ONLY a Place's public display page (without locking the owner portal).
		if ( 'set_place_visibility' === $action ) {
			$pid = absint( $_POST['place_id'] ?? 0 );
			if ( ! current_user_can( 'kojaqom_manage_owners' ) && ! current_user_can( 'edit_post', $pid ) ) {
				wp_die( 'دسترسی غیرمجاز' );
			}
			check_admin_referer( 'kojaqom_set_place_vis_nonce' );
			$vis        = sanitize_key( wp_unslash( $_POST['visibility_status'] ?? 'public' ) );
			$vis_notice = sanitize_text_field( wp_unslash( $_POST['visibility_notice'] ?? '' ) );
			$hide_until = sanitize_text_field( wp_unslash( $_POST['hidden_until'] ?? '' ) );
			if ( $pid > 0 && 'kojaqom_place' === get_post_type( $pid ) && function_exists( 'kojaqom_set_place_visibility_status' ) ) {
				kojaqom_set_place_visibility_status( $pid, $vis, $vis_notice, $hide_until );
				set_transient(
					'kojaqom_admin_notice',
					sprintf( 'وضعیت نمایش صفحه کسب‌وکار «%s» به «%s» تغییر یافت (پنل مالک تغییر نکرد).', get_the_title( $pid ), kojaqom_label( 'place_visibility', $vis ) ),
					30
				);
			}
			wp_safe_redirect( admin_url( 'admin.php?page=kojaqom-crm-owners' ) );
			exit;
		}

		// 6c. Delete Business Owner (with full cascade cleanup to prevent orphan references).
		if ( 'delete_owner' === $action ) {
			if ( ! current_user_can( 'kojaqom_manage_owners' ) ) {
				wp_die( 'دسترسی غیرمجاز' );
			}
			check_admin_referer( 'kojaqom_delete_owner_nonce' );
			$oid = absint( $_POST['owner_id'] ?? 0 );
			if ( $oid > 0 ) {
				// 1) Unlink owned places and resync geo table.
				$owned_place_ids = get_posts(
					array(
						'post_type'      => 'kojaqom_place',
						'post_status'    => 'any',
						'posts_per_page' => -1,
						'fields'         => 'ids',
						'no_found_rows'  => true,
						'meta_query'     => array( array( 'key' => '_kojaqom_owner_id', 'value' => $oid ) ),
					)
				);
				foreach ( $owned_place_ids as $pid ) {
					update_post_meta( (int) $pid, '_kojaqom_owner_id', 0 );
					kojaqom_sync_place_geo_row( (int) $pid );
				}

				// 2) End owner campaigns and sync affected places.
				$camp_place_ids = (array) $wpdb->get_col( $wpdb->prepare( "SELECT DISTINCT place_id FROM {$t['campaigns']} WHERE owner_id = %d", $oid ) );
				$wpdb->update( $t['campaigns'], array( 'status' => 'ended' ), array( 'owner_id' => $oid ), array( '%s' ), array( '%d' ) );
				foreach ( $camp_place_ids as $cpid ) {
					kojaqom_sync_place_campaign_flag( (int) $cpid );
				}

				// 3) Remove owner branches and clear owner_id on tickets & leads.
				$wpdb->delete( $t['branches'], array( 'owner_id' => $oid ), array( '%d' ) );
				$wpdb->update( $t['tickets'], array( 'owner_id' => 0 ), array( 'owner_id' => $oid ), array( '%d' ), array( '%d' ) );
				$wpdb->update( $t['leads'], array( 'owner_id' => 0 ), array( 'owner_id' => $oid ), array( '%d' ), array( '%d' ) );

				// 4) Delete owner record & write audit log.
				$wpdb->delete( $t['owners'], array( 'id' => $oid ), array( '%d' ) );
				if ( function_exists( 'kojaqom_log_system_event' ) ) {
					kojaqom_log_system_event(
						array(
							'log_type'  => 'audit',
							'event_key' => 'owner.deleted',
							'status'    => 'info',
							'ref_id'    => (string) $oid,
							'summary'   => sprintf( 'حذف پرونده صاحب کسب‌وکار #%d و پاک‌سازی ارجاعات مکان‌ها، شعب و کمپین‌ها.', $oid ),
						)
					);
				}
				set_transient( 'kojaqom_admin_notice', 'پرونده صاحب کسب‌وکار و تمام ارجاعات مرتبط (مکان‌ها، شعب و کمپین‌ها) با موفقیت پاک‌سازی و حذف شد.', 30 );
			}
			wp_safe_redirect( admin_url( 'admin.php?page=kojaqom-crm-owners' ) );
			exit;
		}

		// 7. Approve, Reject, or Delete Branch.
		if ( in_array( $action, array( 'approve_branch', 'reject_branch', 'delete_branch' ), true ) ) {
			if ( ! current_user_can( 'kojaqom_manage_owners' ) ) {
				wp_die( 'دسترسی غیرمجاز' );
			}
			check_admin_referer( 'kojaqom_branch_action_nonce' );
			$bid = absint( $_POST['branch_id'] ?? 0 );
			if ( $bid > 0 ) {
				if ( 'approve_branch' === $action ) {
					$wpdb->update( $t['branches'], array( 'status' => 'active' ), array( 'id' => $bid ), array( '%s' ), array( '%d' ) );
					set_transient( 'kojaqom_admin_notice', 'شعبه تایید و فعال شد.', 30 );
				} elseif ( 'reject_branch' === $action ) {
					$wpdb->update( $t['branches'], array( 'status' => 'rejected' ), array( 'id' => $bid ), array( '%s' ), array( '%d' ) );
					set_transient( 'kojaqom_admin_notice', 'شعبه رد شد.', 30 );
				} else {
					$wpdb->delete( $t['branches'], array( 'id' => $bid ), array( '%d' ) );
					set_transient( 'kojaqom_admin_notice', 'شعبه حذف شد.', 30 );
				}
			}
			wp_safe_redirect( admin_url( 'admin.php?page=kojaqom-crm-owners' ) );
			exit;
		}

		// 8. Admin Reply & Status Change on Ticket.
		if ( 'reply_ticket' === $action ) {
			if ( ! current_user_can( 'kojaqom_manage_tickets' ) ) {
				wp_die( 'دسترسی غیرمجاز' );
			}
			check_admin_referer( 'kojaqom_reply_ticket_nonce' );
			$tid    = absint( $_POST['ticket_id'] ?? 0 );
			$body   = sanitize_textarea_field( wp_unslash( $_POST['reply_body'] ?? '' ) );
			$status = sanitize_key( wp_unslash( $_POST['ticket_status'] ?? 'answered' ) );
			if ( $tid > 0 && in_array( $status, array( 'open', 'in_progress', 'answered', 'closed' ), true ) ) {
				if ( '' !== $body ) {
					$wpdb->insert(
						$t['ticket_messages'],
						array(
							'ticket_id'   => $tid,
							'sender_role' => 'admin',
							'sender_name' => wp_get_current_user()->display_name,
							'body'        => $body,
							'created_at'  => current_time( 'mysql' ),
						),
						array( '%d', '%s', '%s', '%s', '%s' )
					);
				}
				$wpdb->update( $t['tickets'], array( 'status' => $status, 'updated_at' => current_time( 'mysql' ) ), array( 'id' => $tid ), array( '%s', '%s' ), array( '%d' ) );
				if ( '' !== $body && function_exists( 'kojaqom_notify_ticket_event' ) ) {
					$tk_row = $wpdb->get_row( $wpdb->prepare( "SELECT * FROM {$t['tickets']} WHERE id = %d", $tid ) );
					if ( $tk_row && ! empty( $tk_row->owner_id ) ) {
						$tk_owner = $wpdb->get_row( $wpdb->prepare( "SELECT * FROM {$t['owners']} WHERE id = %d", (int) $tk_row->owner_id ) );
						if ( $tk_owner ) {
							kojaqom_notify_ticket_event( $tid, (string) $tk_row->subject, $body, (string) ( $tk_owner->email ?? '' ), false, (string) ( $tk_owner->phone ?? '' ) );
						}
					} elseif ( $tk_row && ! empty( $tk_row->reporter_user_id ) ) {
						$rep_u = get_userdata( (int) $tk_row->reporter_user_id );
						if ( $rep_u instanceof WP_User ) {
							$rep_mob = (string) get_user_meta( (int) $rep_u->ID, 'kojaqom_mobile', true );
							kojaqom_notify_ticket_event( $tid, (string) $tk_row->subject, $body, (string) $rep_u->user_email, false, $rep_mob );
						}
					}
				}
				set_transient( 'kojaqom_admin_notice', 'پاسخ و وضعیت تیکت ذخیره شد.', 30 );
			}
			wp_safe_redirect( admin_url( 'admin.php?page=kojaqom-crm-tickets&ticket_id=' . $tid ) );
			exit;
		}

		// 8a2. 1-Click Block Reported Business from Citizen Violation Ticket Thread.
		if ( 'block_place_from_ticket' === $action ) {
			if ( ! current_user_can( 'kojaqom_manage_owners' ) || ! current_user_can( 'kojaqom_manage_tickets' ) ) {
				wp_die( 'دسترسی غیرمجاز' );
			}
			check_admin_referer( 'kojaqom_block_place_from_ticket_nonce' );
			$tid           = absint( $_POST['ticket_id'] ?? 0 );
			$pid           = absint( $_POST['place_id'] ?? 0 );
			$internal_note = mb_substr( sanitize_textarea_field( wp_unslash( $_POST['internal_violation_note'] ?? '' ) ), 0, 3000 );
			$public_notice = mb_substr( sanitize_text_field( wp_unslash( $_POST['public_block_notice'] ?? '' ) ), 0, 240 );
			if ( $pid > 0 && 'kojaqom_place' === get_post_type( $pid ) ) {
				$linked_oid = absint( get_post_meta( $pid, '_kojaqom_owner_id', true ) );
				if ( $linked_oid > 0 && function_exists( 'kojaqom_sync_owner_block_state' ) ) {
					kojaqom_sync_owner_block_state( $linked_oid, true, $internal_note, $public_notice );
				} else {
					update_post_meta( $pid, '_kojaqom_is_blocked', '1' );
					update_post_meta( $pid, '_kojaqom_blocked_at', current_time( 'mysql' ) );
					update_post_meta( $pid, '_kojaqom_blocked_by', get_current_user_id() );
					update_post_meta( $pid, '_kojaqom_internal_violation_note', $internal_note );
					if ( function_exists( 'kojaqom_log_system_event' ) ) {
						kojaqom_log_system_event(
							array(
								'log_type'  => 'audit',
								'event_key' => 'place.blocked',
								'status'    => 'info',
								'ref_id'    => (string) $pid,
								'summary'   => sprintf( 'مسدودسازی مستقیم کسب‌وکار #%d از طریق تیکت گزارش تخلف #%d.', $pid, $tid ),
								'details'   => $internal_note,
							)
						);
					}
				}
				set_transient( 'kojaqom_admin_notice', 'کسب‌وکار گزارش‌شده مسدود شد و پیام محرمانه داخلی برای ادمین‌ها و اپراتورها ذخیره گردید.', 30 );
			}
			wp_safe_redirect( admin_url( 'admin.php?page=kojaqom-crm-tickets&ticket_id=' . $tid ) );
			exit;
		}

		// 8b. 1-Click Ownership Claim Approval from Ticket Thread.
		if ( 'approve_claim_ticket' === $action ) {
			if ( ! current_user_can( 'kojaqom_manage_tickets' ) || ! current_user_can( 'kojaqom_manage_owners' ) ) {
				wp_die( 'دسترسی غیرمجاز' );
			}
			check_admin_referer( 'kojaqom_approve_claim_nonce' );
			$tid        = absint( $_POST['ticket_id'] ?? 0 );
			$owner_name = sanitize_text_field( wp_unslash( $_POST['claim_owner_name'] ?? '' ) );
			$phone      = sanitize_text_field( wp_unslash( $_POST['claim_phone'] ?? '' ) );
			$brand_name = sanitize_text_field( wp_unslash( $_POST['claim_brand_name'] ?? '' ) );

			$tk_row = $tid > 0 ? $wpdb->get_row( $wpdb->prepare( "SELECT * FROM {$t['tickets']} WHERE id = %d", $tid ) ) : null;
			$pid    = $tk_row ? (int) $tk_row->place_id : 0;

			if ( $tk_row && $pid > 0 && 'kojaqom_place' === get_post_type( $pid ) && '' !== $owner_name && '' !== $phone ) {
				$claim_norm     = function_exists( 'kojaqom_normalize_iran_mobile' ) ? kojaqom_normalize_iran_mobile( $phone ) : '';
				$store_phone    = '' !== $claim_norm ? $claim_norm : $phone;
				$existing_owner = $wpdb->get_row( $wpdb->prepare( "SELECT * FROM {$t['owners']} WHERE phone = %s OR phone = %s LIMIT 1", $store_phone, $phone ) );
				if ( ! $existing_owner && '' !== $claim_norm ) {
					$all_owners = $wpdb->get_results( "SELECT * FROM {$t['owners']} WHERE phone <> ''" );
					foreach ( (array) $all_owners as $cand_o ) {
						if ( kojaqom_normalize_iran_mobile( (string) $cand_o->phone ) === $claim_norm ) {
							$existing_owner = $cand_o;
							break;
						}
					}
				}
				$owner_id = $existing_owner ? (int) $existing_owner->id : 0;
				if ( ! $owner_id ) {
					$wpdb->insert(
						$t['owners'],
						array(
							'name'           => $owner_name,
							'phone'          => $store_phone,
							'brand_name'     => $brand_name ?: get_the_title( $pid ),
							'verified'       => 1,
							'plan_type'      => 'free',
							'portal_enabled' => 1,
							'created_at'     => current_time( 'mysql' ),
							'updated_at'     => current_time( 'mysql' ),
						),
						array( '%s', '%s', '%s', '%d', '%s', '%d', '%s', '%s' )
					);
					$owner_id       = (int) $wpdb->insert_id;
					$existing_owner = $wpdb->get_row( $wpdb->prepare( "SELECT * FROM {$t['owners']} WHERE id = %d", $owner_id ) );
				}

				$created_username = '';
				if ( $existing_owner && empty( $existing_owner->wp_user_id ) ) {
					$prov             = kojaqom_provision_owner_wp_user( $owner_id, $owner_name, $phone, (string) ( $existing_owner->email ?? '' ) );
					$created_username = $prov['username'];
				}

				update_post_meta( $pid, '_kojaqom_owner_id', $owner_id );
				kojaqom_sync_place_geo_row( $pid );

				$reply_msg = sprintf( 'مالکیت مکان «%s» با موفقیت تایید و به پرونده صاحب کسب‌وکار #%d متصل شد.', get_the_title( $pid ), $owner_id );
				if ( '' !== $created_username ) {
					$reply_msg .= ' نام کاربری پنل کسب‌وکار: ' . $created_username;
				}
				$wpdb->insert(
					$t['ticket_messages'],
					array(
						'ticket_id'   => $tid,
						'sender_role' => 'admin',
						'sender_name' => wp_get_current_user()->display_name,
						'body'        => $reply_msg,
						'created_at'  => current_time( 'mysql' ),
					),
					array( '%d', '%s', '%s', '%s', '%s' )
				);
				$wpdb->update(
					$t['tickets'],
					array( 'owner_id' => $owner_id, 'status' => 'closed', 'updated_at' => current_time( 'mysql' ) ),
					array( 'id' => $tid ),
					array( '%d', '%s', '%s' ),
					array( '%d' )
				);

				if ( function_exists( 'kojaqom_send_sms' ) ) {
					kojaqom_send_sms(
						$phone,
						sprintf( 'کجاقم: مالکیت مکان «%s» تایید شد و پنل کسب‌وکار شما فعال است.', get_the_title( $pid ) ),
						array(
							'event'  => 'claim.approved',
							'tokens' => array( get_the_title( $pid ), $created_username ?: $phone ),
						)
					);
				}
				if ( function_exists( 'kojaqom_log_system_event' ) ) {
					kojaqom_log_system_event(
						array(
							'log_type'  => 'audit',
							'event_key' => 'claim.approved',
							'status'    => 'ok',
							'ref_id'    => (string) $pid,
							'recipient' => $phone,
							'summary'   => sprintf( 'تایید مالکیت مکان «%s» (#%d) برای %s (پرونده مالک #%d).', get_the_title( $pid ), $pid, $owner_name, $owner_id ),
						)
					);
				}

				set_transient( 'kojaqom_admin_notice', $reply_msg, 30 );
			}
			wp_safe_redirect( admin_url( 'admin.php?page=kojaqom-crm-tickets&ticket_id=' . $tid ) );
			exit;
		}

		// 8c. One-click attach resolved blog/magazine links from a ticket to the place page.
		if ( 'approve_blog_link_ticket' === $action ) {
			if ( ! current_user_can( 'kojaqom_manage_tickets' ) ) {
				wp_die( 'دسترسی غیرمجاز' );
			}
			check_admin_referer( 'kojaqom_approve_blog_link_nonce' );
			$tid       = absint( $_POST['ticket_id'] ?? 0 );
			$place_id  = absint( $_POST['place_id'] ?? 0 );
			$extra_txt = sanitize_textarea_field( wp_unslash( $_POST['extra_blog_urls'] ?? '' ) );
			$tk_row    = $tid > 0 ? $wpdb->get_row( $wpdb->prepare( "SELECT * FROM {$t['tickets']} WHERE id = %d", $tid ) ) : null;
			if ( $tk_row ) {
				if ( 0 === $place_id && ! empty( $tk_row->place_id ) ) {
					$place_id = (int) $tk_row->place_id;
				}
				if ( $place_id > 0 && 'kojaqom_place' === get_post_type( $place_id ) && function_exists( 'kojaqom_resolve_internal_blog_ids_from_text' ) ) {
					$msgs      = $wpdb->get_results( $wpdb->prepare( "SELECT body FROM {$t['ticket_messages']} WHERE ticket_id = %d", $tid ) );
					$all_text  = $extra_txt . "\n";
					foreach ( (array) $msgs as $m ) {
						$all_text .= "\n" . (string) $m->body;
					}
					$resolved  = kojaqom_resolve_internal_blog_ids_from_text( $all_text );
					$new_ids   = $resolved['post_ids'];
					if ( ! empty( $new_ids ) ) {
						$cur_raw = (string) get_post_meta( $place_id, '_kojaqom_related_blog_ids', true );
						$cur_ids = array_values( array_filter( array_map( 'absint', explode( ',', $cur_raw ) ) ) );
						$merged  = array_values( array_unique( array_merge( $cur_ids, $new_ids ) ) );
						update_post_meta( $place_id, '_kojaqom_related_blog_ids', implode( ',', $merged ) );

						$reply_msg = sprintf( 'تعداد %d مطلب وبلاگ/مجله با موفقیت به صفحه «%s» متصل و در صفحه کسب‌وکار فعال شد.', count( $new_ids ), get_the_title( $place_id ) );
						$wpdb->insert(
							$t['ticket_messages'],
							array(
								'ticket_id'   => $tid,
								'sender_role' => 'admin',
								'sender_name' => wp_get_current_user()->display_name,
								'body'        => $reply_msg,
								'created_at'  => current_time( 'mysql' ),
							),
							array( '%d', '%s', '%s', '%s', '%s' )
						);
						$wpdb->update( $t['tickets'], array( 'place_id' => $place_id, 'status' => 'answered', 'updated_at' => current_time( 'mysql' ) ), array( 'id' => $tid ), array( '%d', '%s', '%s' ), array( '%d' ) );
						if ( ! empty( $tk_row->owner_id ) && function_exists( 'kojaqom_notify_ticket_event' ) ) {
							$tk_owner = $wpdb->get_row( $wpdb->prepare( "SELECT email, phone FROM {$t['owners']} WHERE id = %d", (int) $tk_row->owner_id ) );
							if ( $tk_owner && ( ! empty( $tk_owner->email ) || ! empty( $tk_owner->phone ) ) ) {
								kojaqom_notify_ticket_event(
									$tid,
									(string) $tk_row->subject,
									$reply_msg,
									(string) ( $tk_owner->email ?? '' ),
									false,
									(int) $tk_row->owner_id,
									(string) ( $tk_owner->phone ?? '' )
								);
							}
						}
						set_transient( 'kojaqom_admin_notice', $reply_msg, 30 );
					} else {
						set_transient( 'kojaqom_admin_notice', 'هیچ پیوند معتبری از مطالب منتشرشده وبلاگ/مجله همین سایت در متن تیکت شناسایی نشد. می‌توانید مطالب را دستی از صفحه ویرایش مکان متصل کنید.', 30 );
					}
				} else {
					set_transient( 'kojaqom_admin_notice', 'ابتدا کسب‌وکار مقصد را انتخاب کنید تا مطالب وبلاگ به آن متصل شوند.', 30 );
				}
			}
			wp_safe_redirect( admin_url( 'admin.php?page=kojaqom-crm-tickets&ticket_id=' . $tid ) );
			exit;
		}

		// 8d. Offline Qom Province Map System Settings, ZIP Upload/Import, Activation & Deletion.
		if ( 'save_map_settings' === $action ) {
			if ( ! current_user_can( 'kojaqom_manage_settings' ) ) {
				wp_die( 'دسترسی غیرمجاز' );
			}
			check_admin_referer( 'kojaqom_save_map_settings_nonce' );
			if ( function_exists( 'kojaqom_sanitize_map_settings' ) ) {
				$raw_map = isset( $_POST['map_cfg'] ) && is_array( $_POST['map_cfg'] ) ? wp_unslash( $_POST['map_cfg'] ) : array();
				$clean   = kojaqom_sanitize_map_settings( $raw_map );
				if ( ! empty( $_POST['bump_map_version'] ) ) {
					$clean['map_version'] = (string) time();
				}
				update_option( 'kojaqom_map_settings', $clean );
				set_transient( 'kojaqom_admin_notice', 'تنظیمات سیستم نقشه استان قم ذخیره شد. تمامی نشانک‌ها (پین‌های) ثبت‌شده روی نقشه بدون هیچ تغییری حفظ شدند.', 30 );
			}
			wp_safe_redirect( admin_url( 'admin.php?page=kojaqom-crm-settings#kq-offline-map-manager' ) );
			exit;
		}

		if ( 'upload_offline_map_zip' === $action ) {
			if ( ! current_user_can( 'kojaqom_manage_settings' ) ) {
				wp_die( 'دسترسی غیرمجاز' );
			}
			check_admin_referer( 'kojaqom_upload_map_zip_nonce' );
			if ( ! empty( $_FILES['map_pack_zip']['tmp_name'] ) && empty( $_FILES['map_pack_zip']['error'] ) && function_exists( 'kojaqom_extract_offline_map_zip' ) ) {
				$orig_name = sanitize_file_name( (string) ( $_FILES['map_pack_zip']['name'] ?? '' ) );
				if ( ! preg_match( '/\.zip$/i', $orig_name ) ) {
					set_transient( 'kojaqom_admin_notice', 'فقط فایل فشرده با پسوند .zip مجاز است.', 30 );
				} else {
					$res = kojaqom_extract_offline_map_zip( (string) $_FILES['map_pack_zip']['tmp_name'] );
					if ( ! empty( $res['ok'] ) ) {
						if ( ! empty( $_POST['activate_after_extract'] ) && function_exists( 'kojaqom_activate_offline_map_pack' ) ) {
							kojaqom_activate_offline_map_pack( $res['pack_id'], 'offline_hybrid' );
						}
						set_transient( 'kojaqom_admin_notice', sprintf( 'بسته نقشه آفلاین «%s» با %d کاشی معتبر استخراج شد.', $res['pack_id'], (int) $res['extracted'] ), 30 );
					} else {
						set_transient( 'kojaqom_admin_notice', 'خطا در استخراج بسته نقشه: ' . (string) ( $res['error'] ?? 'نامشخص' ), 30 );
					}
				}
			} else {
				set_transient( 'kojaqom_admin_notice', 'لطفاً یک فایل ZIP معتبر برای بسته کاشی‌های نقشه انتخاب کنید.', 30 );
			}
			wp_safe_redirect( admin_url( 'admin.php?page=kojaqom-crm-settings#kq-offline-map-manager' ) );
			exit;
		}

		if ( 'import_offline_map_zip' === $action ) {
			if ( ! current_user_can( 'kojaqom_manage_settings' ) ) {
				wp_die( 'دسترسی غیرمجاز' );
			}
			check_admin_referer( 'kojaqom_import_map_zip_nonce' );
			$fname = sanitize_file_name( wp_unslash( $_POST['import_filename'] ?? '' ) );
			if ( preg_match( '/^[a-zA-Z0-9._-]+\.zip$/i', $fname ) && function_exists( 'kojaqom_get_offline_maps_paths' ) && function_exists( 'kojaqom_extract_offline_map_zip' ) ) {
				$paths    = kojaqom_get_offline_maps_paths();
				$zip_path = $paths['import_dir'] . '/' . $fname;
				$res      = kojaqom_extract_offline_map_zip( $zip_path );
				if ( ! empty( $res['ok'] ) ) {
					if ( ! empty( $_POST['activate_after_extract'] ) && function_exists( 'kojaqom_activate_offline_map_pack' ) ) {
						kojaqom_activate_offline_map_pack( $res['pack_id'], 'offline_hybrid' );
					}
					set_transient( 'kojaqom_admin_notice', sprintf( 'فایل «%s» به نسخه آفلاین «%s» (%d کاشی) تبدیل و نصب شد.', $fname, $res['pack_id'], (int) $res['extracted'] ), 30 );
				} else {
					set_transient( 'kojaqom_admin_notice', 'خطا در ایمپورت بسته نقشه: ' . (string) ( $res['error'] ?? 'نامشخص' ), 30 );
				}
			}
			wp_safe_redirect( admin_url( 'admin.php?page=kojaqom-crm-settings#kq-offline-map-manager' ) );
			exit;
		}

		if ( 'activate_offline_map_pack' === $action ) {
			if ( ! current_user_can( 'kojaqom_manage_settings' ) ) {
				wp_die( 'دسترسی غیرمجاز' );
			}
			check_admin_referer( 'kojaqom_pack_action_nonce' );
			$pack_id = sanitize_file_name( wp_unslash( $_POST['pack_id'] ?? '' ) );
			$sw_src  = sanitize_key( wp_unslash( $_POST['switch_source'] ?? '' ) );
			$res     = function_exists( 'kojaqom_activate_offline_map_pack' ) ? kojaqom_activate_offline_map_pack( $pack_id, $sw_src ) : array( 'ok' => false, 'error' => 'ماژول غیرفعال است.' );
			set_transient(
				'kojaqom_admin_notice',
				! empty( $res['ok'] )
					? sprintf( 'نسخه نقشه آفلاین «%s» با موفقیت فعال شد و کش مرورگرها به‌صورت خودکار تازه گردید.', $pack_id )
					: 'خطا: ' . (string) ( $res['error'] ?? 'نامشخص' ),
				30
			);
			wp_safe_redirect( admin_url( 'admin.php?page=kojaqom-crm-settings#kq-offline-map-manager' ) );
			exit;
		}

		if ( 'delete_offline_map_pack' === $action ) {
			if ( ! current_user_can( 'kojaqom_manage_settings' ) ) {
				wp_die( 'دسترسی غیرمجاز' );
			}
			check_admin_referer( 'kojaqom_pack_action_nonce' );
			$pack_id = sanitize_file_name( wp_unslash( $_POST['pack_id'] ?? '' ) );
			$res     = function_exists( 'kojaqom_delete_offline_map_pack' ) ? kojaqom_delete_offline_map_pack( $pack_id ) : array( 'ok' => false, 'error' => 'ماژول غیرفعال است.' );
			set_transient(
				'kojaqom_admin_notice',
				! empty( $res['ok'] )
					? sprintf( 'نسخه قدیمی نقشه «%s» با موفقیت حذف شد.', $pack_id )
					: 'خطا: ' . (string) ( $res['error'] ?? 'نامشخص' ),
				30
			);
			wp_safe_redirect( admin_url( 'admin.php?page=kojaqom-crm-settings#kq-offline-map-manager' ) );
			exit;
		}

		// 9. Create / Toggle / Bulk / Delete CRM Task & Mark Communications Read.
		if ( 'create_task' === $action ) {
			if ( ! current_user_can( 'kojaqom_manage_tasks' ) ) {
				wp_die( 'دسترسی غیرمجاز' );
			}
			check_admin_referer( 'kojaqom_create_task_nonce' );
			$title = sanitize_text_field( wp_unslash( $_POST['title'] ?? '' ) );
			if ( '' !== $title ) {
				$prio         = sanitize_key( wp_unslash( $_POST['priority'] ?? 'medium' ) );
				$task_st      = sanitize_key( wp_unslash( $_POST['status'] ?? 'new' ) );
				if ( ! in_array( $task_st, array( 'new', 'in_progress', 'done' ), true ) ) {
					$task_st = 'new';
				}
				$target_ref  = sanitize_text_field( wp_unslash( $_POST['target_ref'] ?? '' ) );
				$target_type = null;
				$target_id   = null;
				$target_name = null;
				if ( preg_match( '/^(lead|owner):(\d+)$/', $target_ref, $m ) ) {
					$t_type = $m[1];
					$t_id   = absint( $m[2] );
					if ( $t_id > 0 ) {
						if ( 'lead' === $t_type ) {
							$lr = $wpdb->get_row( $wpdb->prepare( "SELECT business_name FROM {$t['leads']} WHERE id = %d", $t_id ) );
							if ( $lr ) {
								$target_type = 'lead';
								$target_id   = $t_id;
								$target_name = 'سرنخ: ' . (string) $lr->business_name;
							}
						} elseif ( 'owner' === $t_type ) {
							$or = $wpdb->get_row( $wpdb->prepare( "SELECT name, brand_name FROM {$t['owners']} WHERE id = %d", $t_id ) );
							if ( $or ) {
								$target_type = 'owner';
								$target_id   = $t_id;
								$target_name = 'مالک: ' . (string) ( $or->brand_name ?: $or->name );
							}
						}
					}
				}
				$cur_user     = wp_get_current_user();
				$primary_role = ! empty( $cur_user->roles ) ? sanitize_key( (string) reset( $cur_user->roles ) ) : 'kojaqom_crm_manager';
				$wpdb->insert(
					$t['tasks'],
					array(
						'title'         => $title,
						'target_type'   => $target_type,
						'target_id'     => $target_id,
						'target_name'   => $target_name,
						'assignee_name' => sanitize_text_field( wp_unslash( $_POST['assignee_name'] ?? $cur_user->display_name ) ),
						'assignee_role' => $primary_role,
						'due_date'      => sanitize_text_field( wp_unslash( $_POST['due_date'] ?? wp_date( 'Y-m-d' ) ) ),
						'priority'      => in_array( $prio, array( 'low', 'medium', 'high' ), true ) ? $prio : 'medium',
						'status'        => $task_st,
						'completed'     => 'done' === $task_st ? 1 : 0,
						'created_at'    => current_time( 'mysql' ),
					),
					array( '%s', '%s', '%d', '%s', '%s', '%s', '%s', '%s', '%s', '%d', '%s' )
				);
				set_transient( 'kojaqom_admin_notice', 'وظیفه پیگیری جدید ثبت شد.', 30 );
			}
			wp_safe_redirect( admin_url( 'admin.php?page=kojaqom-crm-tasks' ) );
			exit;
		}

		if ( 'toggle_task' === $action ) {
			if ( ! current_user_can( 'kojaqom_manage_tasks' ) ) {
				wp_die( 'دسترسی غیرمجاز' );
			}
			check_admin_referer( 'kojaqom_toggle_task_nonce' );
			$task_id = absint( $_POST['task_id'] ?? 0 );
			$done    = ! empty( $_POST['done'] ) ? 1 : 0;
			if ( $task_id > 0 ) {
				$wpdb->update(
					$t['tasks'],
					array( 'completed' => $done, 'status' => $done ? 'done' : 'in_progress' ),
					array( 'id' => $task_id ),
					array( '%d', '%s' ),
					array( '%d' )
				);
			}
			wp_safe_redirect( admin_url( 'admin.php?page=kojaqom-crm-tasks' ) );
			exit;
		}

		if ( 'bulk_tasks' === $action ) {
			if ( ! current_user_can( 'kojaqom_manage_tasks' ) ) {
				wp_die( 'دسترسی غیرمجاز' );
			}
			check_admin_referer( 'kojaqom_bulk_tasks_nonce' );
			$bulk_op  = sanitize_key( wp_unslash( $_POST['bulk_op'] ?? '' ) );
			$raw_ids  = isset( $_POST['task_ids'] ) && is_array( $_POST['task_ids'] ) ? $_POST['task_ids'] : array();
			$task_ids = array_values( array_unique( array_filter( array_map( 'absint', $raw_ids ) ) ) );
			if ( ! empty( $task_ids ) && in_array( $bulk_op, array( 'mark_done', 'mark_open', 'delete_selected' ), true ) ) {
				$ph = implode( ',', array_fill( 0, count( $task_ids ), '%d' ) );
				if ( 'delete_selected' === $bulk_op ) {
					$wpdb->query( $wpdb->prepare( "DELETE FROM {$t['tasks']} WHERE id IN ({$ph})", ...$task_ids ) );
					set_transient( 'kojaqom_admin_notice', sprintf( '%d وظیفه انتخاب‌شده حذف شد.', count( $task_ids ) ), 30 );
				} elseif ( 'mark_done' === $bulk_op ) {
					$wpdb->query( $wpdb->prepare( "UPDATE {$t['tasks']} SET completed = 1, status = 'done' WHERE id IN ({$ph})", ...$task_ids ) );
					set_transient( 'kojaqom_admin_notice', sprintf( '%d وظیفه به عنوان انجام‌شده ثبت شد.', count( $task_ids ) ), 30 );
				} else {
					$wpdb->query( $wpdb->prepare( "UPDATE {$t['tasks']} SET completed = 0, status = 'in_progress' WHERE id IN ({$ph})", ...$task_ids ) );
					set_transient( 'kojaqom_admin_notice', sprintf( '%d وظیفه مجدداً بازگشایی شد.', count( $task_ids ) ), 30 );
				}
			}
			wp_safe_redirect( admin_url( 'admin.php?page=kojaqom-crm-tasks' ) );
			exit;
		}

		if ( 'delete_task' === $action ) {
			if ( ! current_user_can( 'kojaqom_manage_tasks' ) ) {
				wp_die( 'دسترسی غیرمجاز' );
			}
			check_admin_referer( 'kojaqom_delete_task_nonce' );
			$task_id = absint( $_POST['task_id'] ?? 0 );
			if ( $task_id > 0 ) {
				$wpdb->delete( $t['tasks'], array( 'id' => $task_id ), array( '%d' ) );
				set_transient( 'kojaqom_admin_notice', 'وظیفه حذف شد.', 30 );
			}
			wp_safe_redirect( admin_url( 'admin.php?page=kojaqom-crm-tasks' ) );
			exit;
		}

		if ( 'mark_comm_read' === $action ) {
			if ( ! current_user_can( 'kojaqom_manage_tasks' ) ) {
				wp_die( 'دسترسی غیرمجاز' );
			}
			check_admin_referer( 'kojaqom_mark_comm_nonce' );
			$cid = absint( $_POST['comm_id'] ?? 0 );
			if ( $cid > 0 ) {
				$wpdb->update( $t['communications'], array( 'is_read' => 1 ), array( 'id' => $cid ), array( '%d' ), array( '%d' ) );
			}
			wp_safe_redirect( admin_url( 'admin.php?page=kojaqom-crm-tasks' ) );
			exit;
		}

		if ( 'mark_all_comms_read' === $action ) {
			if ( ! current_user_can( 'kojaqom_manage_tasks' ) ) {
				wp_die( 'دسترسی غیرمجاز' );
			}
			check_admin_referer( 'kojaqom_mark_all_comms_nonce' );
			$wpdb->query( "UPDATE {$t['communications']} SET is_read = 1 WHERE is_read = 0" );
			set_transient( 'kojaqom_admin_notice', 'تمامی پیام‌های ارتباطی به عنوان خوانده‌شده علامت‌گذاری شدند.', 30 );
			wp_safe_redirect( admin_url( 'admin.php?page=kojaqom-crm-tasks' ) );
			exit;
		}

		if ( 'create_comm_log' === $action ) {
			if ( ! current_user_can( 'kojaqom_manage_tasks' ) ) {
				wp_die( 'دسترسی غیرمجاز' );
			}
			check_admin_referer( 'kojaqom_create_comm_nonce' );
			$target  = sanitize_text_field( wp_unslash( $_POST['target_name'] ?? '' ) );
			$summary = sanitize_textarea_field( wp_unslash( $_POST['summary'] ?? '' ) );
			if ( '' !== $target && '' !== $summary ) {
				$ctype      = sanitize_key( wp_unslash( $_POST['comm_type'] ?? 'call' ) );
				$dir        = sanitize_key( wp_unslash( $_POST['direction'] ?? 'outbound' ) );
				$ttype      = sanitize_key( wp_unslash( $_POST['target_type'] ?? 'manual' ) );
				$tid_ref    = absint( $_POST['target_id'] ?? 0 );
				$agent_name = wp_get_current_user()->display_name ?: 'کارشناس CRM';
				$wpdb->insert(
					$t['communications'],
					array(
						'comm_type'    => in_array( $ctype, array( 'call', 'whatsapp', 'sms', 'email', 'message', 'contact_form' ), true ) ? $ctype : 'call',
						'target_type'  => in_array( $ttype, array( 'manual', 'owner', 'lead', 'public_contact' ), true ) ? $ttype : 'manual',
						'target_id'    => $tid_ref,
						'direction'    => in_array( $dir, array( 'inbound', 'outbound' ), true ) ? $dir : 'outbound',
						'target_name'  => $target,
						'contact_info' => sanitize_text_field( wp_unslash( $_POST['contact_info'] ?? '' ) ),
						'subject'      => sanitize_text_field( wp_unslash( $_POST['subject'] ?? 'پیگیری دستی CRM' ) ),
						'summary'      => $summary,
						'agent_name'   => $agent_name,
						'is_read'      => 1,
						'created_at'   => current_time( 'mysql' ),
					),
					array( '%s', '%s', '%d', '%s', '%s', '%s', '%s', '%s', '%s', '%d', '%s' )
				);
				set_transient( 'kojaqom_admin_notice', 'گزارش تماس / پیگیری با موفقیت ثبت شد.', 30 );
			}
			wp_safe_redirect( admin_url( 'admin.php?page=kojaqom-crm-tasks' ) );
			exit;
		}

		if ( 'delete_comm' === $action ) {
			if ( ! current_user_can( 'kojaqom_manage_tasks' ) ) {
				wp_die( 'دسترسی غیرمجاز' );
			}
			check_admin_referer( 'kojaqom_delete_comm_nonce' );
			$cid = absint( $_POST['comm_id'] ?? 0 );
			if ( $cid > 0 ) {
				$wpdb->delete( $t['communications'], array( 'id' => $cid ), array( '%d' ) );
				set_transient( 'kojaqom_admin_notice', 'پیام ارتباطی حذف شد.', 30 );
			}
			wp_safe_redirect( admin_url( 'admin.php?page=kojaqom-crm-tasks' ) );
			exit;
		}

		// 10. Create / Status-Update / Delete VIP Campaign & Auto-Sync Place VIP Flags.
		if ( 'create_campaign' === $action ) {
			if ( ! current_user_can( 'kojaqom_manage_campaigns' ) ) {
				wp_die( 'دسترسی غیرمجاز' );
			}
			check_admin_referer( 'kojaqom_create_campaign_nonce' );
			$title    = sanitize_text_field( wp_unslash( $_POST['title'] ?? '' ) );
			$owner_id = absint( $_POST['owner_id'] ?? 0 );
			$place_id = absint( $_POST['place_id'] ?? 0 );
			$days     = max( 1, min( 365, absint( $_POST['duration_days'] ?? 30 ) ) );
			$slot     = sanitize_key( wp_unslash( $_POST['slot_type'] ?? 'map_pin_vip' ) );
			$budget   = absint( $_POST['budget_toman'] ?? 0 );

			if ( '' !== $title && $place_id > 0 && 'kojaqom_place' === get_post_type( $place_id ) ) {
				if ( $owner_id <= 0 ) {
					$owner_id = absint( get_post_meta( $place_id, '_kojaqom_owner_id', true ) );
				}
				$end_date = wp_date( 'Y-m-d H:i:s', time() + $days * DAY_IN_SECONDS );
				$wpdb->insert(
					$t['campaigns'],
					array(
						'title'        => $title,
						'owner_id'     => $owner_id,
						'place_id'     => $place_id,
						'slot_type'    => in_array( $slot, array( 'map_pin_vip', 'homepage_featured', 'category_top', 'online_featured', 'online_vip' ), true ) ? $slot : 'map_pin_vip',
						'status'       => 'active',
						'start_date'   => current_time( 'mysql' ),
						'end_date'     => $end_date,
						'budget_toman' => $budget,
						'created_at'   => current_time( 'mysql' ),
					),
					array( '%s', '%d', '%d', '%s', '%s', '%s', '%s', '%d', '%s' )
				);
				kojaqom_sync_place_campaign_flag( $place_id );
				set_transient( 'kojaqom_admin_notice', 'کمپین تبلیغاتی فعال و جایگاه VIP مکان همگام‌سازی شد.', 30 );
			} else {
				set_transient( 'kojaqom_admin_notice', 'خطا: مکان انتخاب‌شده معتبر نیست. لطفاً یک مکان ثبت‌شده انتخاب کنید.', 30 );
			}
			wp_safe_redirect( admin_url( 'admin.php?page=kojaqom-crm-campaigns' ) );
			exit;
		}

		if ( 'update_campaign_status' === $action ) {
			if ( ! current_user_can( 'kojaqom_manage_campaigns' ) ) {
				wp_die( 'دسترسی غیرمجاز' );
			}
			check_admin_referer( 'kojaqom_campaign_status_nonce' );
			$cid    = absint( $_POST['campaign_id'] ?? 0 );
			$status = sanitize_key( wp_unslash( $_POST['new_status'] ?? 'paused' ) );
			$camp   = $cid > 0 ? $wpdb->get_row( $wpdb->prepare( "SELECT place_id FROM {$t['campaigns']} WHERE id = %d", $cid ) ) : null;
			if ( $camp && in_array( $status, array( 'active', 'paused', 'ended' ), true ) ) {
				$wpdb->update( $t['campaigns'], array( 'status' => $status ), array( 'id' => $cid ), array( '%s' ), array( '%d' ) );
				kojaqom_sync_place_campaign_flag( (int) $camp->place_id );
				set_transient( 'kojaqom_admin_notice', 'وضعیت کمپین و نشان VIP مکان همگام‌سازی شد.', 30 );
			}
			wp_safe_redirect( admin_url( 'admin.php?page=kojaqom-crm-campaigns' ) );
			exit;
		}

		if ( 'delete_campaign' === $action ) {
			if ( ! current_user_can( 'kojaqom_manage_campaigns' ) ) {
				wp_die( 'دسترسی غیرمجاز' );
			}
			check_admin_referer( 'kojaqom_delete_campaign_nonce' );
			$cid  = absint( $_POST['campaign_id'] ?? 0 );
			$camp = $cid > 0 ? $wpdb->get_row( $wpdb->prepare( "SELECT place_id FROM {$t['campaigns']} WHERE id = %d", $cid ) ) : null;
			if ( $camp ) {
				$wpdb->delete( $t['campaigns'], array( 'id' => $cid ), array( '%d' ) );
				kojaqom_sync_place_campaign_flag( (int) $camp->place_id );
				if ( function_exists( 'kojaqom_log_system_event' ) ) {
					kojaqom_log_system_event(
						array(
							'log_type'  => 'audit',
							'event_key' => 'campaign.deleted',
							'status'    => 'info',
							'ref_id'    => (string) $cid,
							'summary'   => sprintf( 'حذف کمپین تبلیغاتی #%d و همگام‌سازی مکان #%d.', $cid, (int) $camp->place_id ),
						)
					);
				}
				set_transient( 'kojaqom_admin_notice', 'کمپین حذف و وضعیت مکان بروزرسانی شد.', 30 );
			}
			wp_safe_redirect( admin_url( 'admin.php?page=kojaqom-crm-campaigns' ) );
			exit;
		}

		// 11. Create / Status-Update / Delete Timed Discounts & Coupons (`kojaqom_offers`).
		if ( 'create_offer' === $action ) {
			if ( ! current_user_can( 'kojaqom_manage_campaigns' ) ) {
				wp_die( 'دسترسی غیرمجاز' );
			}
			check_admin_referer( 'kojaqom_create_offer_nonce' );
			$place_id       = absint( $_POST['offer_place_id'] ?? 0 );
			$title          = mb_substr( sanitize_text_field( wp_unslash( $_POST['offer_title'] ?? '' ) ), 0, 180 );
			$discount_label = mb_substr( sanitize_text_field( wp_unslash( $_POST['offer_discount_label'] ?? '' ) ), 0, 60 );
			$coupon_code    = mb_substr( preg_replace( '/[^A-Z0-9_-]/', '', strtoupper( trim( (string) wp_unslash( $_POST['offer_coupon_code'] ?? '' ) ) ) ), 0, 32 );
			$offer_scope    = sanitize_key( wp_unslash( $_POST['offer_scope'] ?? 'both' ) );
			$expires_raw    = sanitize_text_field( wp_unslash( $_POST['offer_expires_at'] ?? '' ) );
			$desc           = mb_substr( sanitize_textarea_field( wp_unslash( $_POST['offer_description'] ?? '' ) ), 0, 800 );

			if ( $place_id > 0 && 'kojaqom_place' === get_post_type( $place_id ) && '' !== $title && '' !== $discount_label && preg_match( '/^\d{4}-\d{2}-\d{2}$/', $expires_raw ) ) {
				$owner_id = absint( get_post_meta( $place_id, '_kojaqom_owner_id', true ) );
				$now_sql  = current_time( 'mysql' );
				$wpdb->insert(
					$t['offers'],
					array(
						'owner_id'       => $owner_id,
						'place_id'       => $place_id,
						'title'          => $title,
						'description'    => $desc,
						'coupon_code'    => $coupon_code,
						'discount_label' => $discount_label,
						'offer_scope'    => in_array( $offer_scope, array( 'in_person', 'online', 'both' ), true ) ? $offer_scope : 'both',
						'starts_at'      => $now_sql,
						'expires_at'     => $expires_raw . ' 23:59:59',
						'status'         => 'active',
						'usage_clicks'   => 0,
						'created_at'     => $now_sql,
						'updated_at'     => $now_sql,
					),
					array( '%d', '%d', '%s', '%s', '%s', '%s', '%s', '%s', '%s', '%s', '%d', '%s', '%s' )
				);
				set_transient( 'kojaqom_admin_notice', 'تخفیف و کوپن زمان‌دار با موفقیت ایجاد و فعال شد.', 30 );
			} else {
				set_transient( 'kojaqom_admin_notice', 'خطا: لطفاً مکان معتبر، عنوان تخفیف، برچسب تخفیف و تاریخ انقضا را وارد کنید.', 30 );
			}
			wp_safe_redirect( admin_url( 'admin.php?page=kojaqom-crm-campaigns#kq-admin-offers' ) );
			exit;
		}

		if ( 'update_offer_status' === $action ) {
			if ( ! current_user_can( 'kojaqom_manage_campaigns' ) ) {
				wp_die( 'دسترسی غیرمجاز' );
			}
			check_admin_referer( 'kojaqom_offer_status_nonce' );
			$oid = absint( $_POST['offer_id'] ?? 0 );
			$nst = sanitize_key( wp_unslash( $_POST['new_status'] ?? 'paused' ) );
			if ( $oid > 0 && in_array( $nst, array( 'active', 'paused', 'expired' ), true ) ) {
				$wpdb->update(
					$t['offers'],
					array( 'status' => $nst, 'updated_at' => current_time( 'mysql' ) ),
					array( 'id' => $oid ),
					array( '%s', '%s' ),
					array( '%d' )
				);
				set_transient( 'kojaqom_admin_notice', 'وضعیت تخفیف زمان‌دار بروزرسانی شد.', 30 );
			}
			wp_safe_redirect( admin_url( 'admin.php?page=kojaqom-crm-campaigns#kq-admin-offers' ) );
			exit;
		}

		if ( 'delete_offer' === $action ) {
			if ( ! current_user_can( 'kojaqom_manage_campaigns' ) ) {
				wp_die( 'دسترسی غیرمجاز' );
			}
			check_admin_referer( 'kojaqom_delete_offer_nonce' );
			$oid = absint( $_POST['offer_id'] ?? 0 );
			if ( $oid > 0 ) {
				$wpdb->delete( $t['offers'], array( 'id' => $oid ), array( '%d' ) );
				set_transient( 'kojaqom_admin_notice', 'تخفیف زمان‌دار حذف شد.', 30 );
			}
			wp_safe_redirect( admin_url( 'admin.php?page=kojaqom-crm-campaigns#kq-admin-offers' ) );
			exit;
		}
	}
);

/**
 * Helper to show transient admin notice.
 */
function kojaqom_admin_show_notice(): void {
	$msg = get_transient( 'kojaqom_admin_notice' );
	if ( $msg ) {
		delete_transient( 'kojaqom_admin_notice' );
		echo '<div class="notice notice-success is-dismissible"><p>' . esc_html( (string) $msg ) . '</p></div>';
	}
}

/**
 * 1. CRM Dashboard Overview.
 */
function kojaqom_admin_render_dashboard(): void {
	if ( ! current_user_can( 'kojaqom_access_crm' ) ) {
		wp_die( 'دسترسی غیرمجاز' );
	}
	global $wpdb;
	$t            = kojaqom_get_tables();
	$places_count = wp_count_posts( 'kojaqom_place' );
	$leads_count  = (int) $wpdb->get_var( "SELECT COUNT(*) FROM {$t['leads']}" );
	$owners_count = (int) $wpdb->get_var( "SELECT COUNT(*) FROM {$t['owners']}" );
	$open_tickets = (int) $wpdb->get_var( "SELECT COUNT(*) FROM {$t['tickets']} WHERE status IN ('open','in_progress')" );
	$open_tasks   = (int) $wpdb->get_var( "SELECT COUNT(*) FROM {$t['tasks']} WHERE completed = 0" );
	$active_camps = (int) $wpdb->get_var( "SELECT COUNT(*) FROM {$t['campaigns']} WHERE status = 'active'" );
	$unread_comms = (int) $wpdb->get_var( "SELECT COUNT(*) FROM {$t['communications']} WHERE is_read = 0" );
	?>
	<div class="wrap">
		<h1>داشبورد مدیریت و CRM کجاقم (نسخه انتشار <?php echo esc_html( KOJAQOM_CORE_VERSION ); ?>)</h1>
		<?php kojaqom_admin_show_notice(); ?>
		<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(175px,1fr));gap:12px;margin:20px 0;">
			<div class="card"><h3>مکان‌های منتشرشده</h3><p style="font-size:26px;font-weight:700;"><?php echo esc_html( number_format_i18n( (int) ( $places_count->publish ?? 0 ) ) ); ?></p></div>
			<div class="card"><h3>سرنخ‌های فروش</h3><p style="font-size:26px;font-weight:700;"><?php echo esc_html( number_format_i18n( $leads_count ) ); ?></p></div>
			<div class="card"><h3>صاحبان کسب‌وکار</h3><p style="font-size:26px;font-weight:700;"><?php echo esc_html( number_format_i18n( $owners_count ) ); ?></p></div>
			<div class="card"><h3>تیکت‌های باز</h3><p style="font-size:26px;font-weight:700;"><?php echo esc_html( number_format_i18n( $open_tickets ) ); ?></p></div>
			<div class="card"><h3>وظایف باز CRM</h3><p style="font-size:26px;font-weight:700;"><?php echo esc_html( number_format_i18n( $open_tasks ) ); ?></p></div>
			<div class="card"><h3>کمپین‌های VIP</h3><p style="font-size:26px;font-weight:700;"><?php echo esc_html( number_format_i18n( $active_camps ) ); ?></p></div>
			<div class="card"><h3>پیام‌های خوانده‌نشده</h3><p style="font-size:26px;font-weight:700;"><?php echo esc_html( number_format_i18n( $unread_comms ) ); ?></p></div>
		</div>
		<p style="display:flex;flex-wrap:wrap;gap:6px;">
			<a class="button button-primary" href="<?php echo esc_url( admin_url( 'admin.php?page=kojaqom-crm-leads' ) ); ?>">پایپ‌لاین سرنخ‌ها</a>
			<a class="button" href="<?php echo esc_url( admin_url( 'admin.php?page=kojaqom-crm-owners' ) ); ?>">صاحبان کسب‌وکار و شعب</a>
			<a class="button" href="<?php echo esc_url( admin_url( 'admin.php?page=kojaqom-crm-tickets' ) ); ?>">تیکت‌ها و گزارش‌ها</a>
			<a class="button" href="<?php echo esc_url( admin_url( 'admin.php?page=kojaqom-crm-tasks' ) ); ?>">وظایف و پیام‌ها</a>
			<a class="button" href="<?php echo esc_url( admin_url( 'admin.php?page=kojaqom-crm-campaigns' ) ); ?>">کمپین‌های VIP</a>
			<a class="button" href="<?php echo esc_url( admin_url( 'admin.php?page=kojaqom-crm-reports' ) ); ?>">گزارش‌ها و خروجی CSV</a>
			<a class="button button-primary" href="<?php echo esc_url( admin_url( 'admin.php?page=kojaqom-crm-pages-editor' ) ); ?>">ویرایشگر کل صفحات نمایشی</a>
			<a class="button" href="<?php echo esc_url( admin_url( 'admin.php?page=kojaqom-crm-settings' ) ); ?>">تنظیمات، درگاه و پیامک</a>
			<?php if ( function_exists( 'kojaqom_is_main_admin' ) && kojaqom_is_main_admin() ) : ?>
				<a class="button" href="<?php echo esc_url( admin_url( 'admin.php?page=kojaqom-crm-permissions' ) ); ?>">سطوح دسترسی</a>
				<a class="button" href="<?php echo esc_url( admin_url( 'admin.php?page=kojaqom-crm-permissions&tab=logs' ) ); ?>">گزارش پیامک و ممیزی</a>
			<?php endif; ?>
		</p>

		<?php
		$avail_gws   = function_exists( 'kojaqom_get_available_payment_gateways' ) ? kojaqom_get_available_payment_gateways() : array();
		$sms_ready   = function_exists( 'kojaqom_is_sms_ready' ) && kojaqom_is_sms_ready();
		$cron_next   = wp_next_scheduled( 'kojaqom_daily_crm_cron' );
		$ts_cfg      = function_exists( 'kojaqom_get_turnstile_config' ) ? kojaqom_get_turnstile_config() : array( 'enabled' => false );
		$gw_summary  = ! empty( $avail_gws ) ? implode( '، ', array_values( $avail_gws ) ) : 'پیکربندی نشده';
		?>
		<div class="card" style="max-width:960px;margin-top:18px;">
			<h2 style="margin-top:0;">وضعیت سلامت و اتصالات سامانه</h2>
			<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px;">
				<div style="padding:10px 12px;border:1px solid #e2e8f0;border-radius:8px;">
					<strong>درگاه پرداخت آنلاین:</strong><br/>
					<span style="color:<?php echo ! empty( $avail_gws ) ? '#0f766e' : '#b45309'; ?>;"><?php echo esc_html( ! empty( $avail_gws ) ? '✓ فعال (' . $gw_summary . ')' : '⚠ غیرفعال (نیاز به تنظیم)' ); ?></span>
				</div>
				<div style="padding:10px 12px;border:1px solid #e2e8f0;border-radius:8px;">
					<strong>سامانه پیامکی (OTP / اعلان):</strong><br/>
					<span style="color:<?php echo $sms_ready ? '#0f766e' : '#b45309'; ?>;"><?php echo esc_html( $sms_ready ? '✓ متصل و آماده ارسال' : '⚠ غیرفعال (اطلاعات تکمیل نشده)' ); ?></span>
				</div>
				<div style="padding:10px 12px;border:1px solid #e2e8f0;border-radius:8px;">
					<strong>اتوماسیون روزانه (Cron):</strong><br/>
					<span style="color:<?php echo $cron_next ? '#0f766e' : '#b91c1c'; ?>;"><?php echo esc_html( $cron_next ? '✓ زمان‌بندی فعال (' . kojaqom_jdate( wp_date( 'Y-m-d H:i:s', (int) $cron_next ), true ) . ')' : '⚠ زمان‌بندی نشده' ); ?></span>
				</div>
				<div style="padding:10px 12px;border:1px solid #e2e8f0;border-radius:8px;">
					<strong>ضدربات فرم‌ها (Turnstile):</strong><br/>
					<span style="color:<?php echo ! empty( $ts_cfg['enabled'] ) ? '#0f766e' : '#64748b'; ?>;"><?php echo esc_html( ! empty( $ts_cfg['enabled'] ) ? '✓ فعال روی فرم‌های عمومی' : 'اختیاری (غیرفعال)' ); ?></span>
				</div>
			</div>
		</div>
	</div>
	<?php
}

/**
 * 2. Leads & Pipeline Management (with Search, Stage Filter, Pagination & Full Field Editing).
 */
function kojaqom_admin_render_leads(): void {
	if ( ! current_user_can( 'kojaqom_manage_leads' ) ) {
		wp_die( 'دسترسی غیرمجاز' );
	}
	global $wpdb;
	$t = kojaqom_get_tables();

	$search       = isset( $_GET['s'] ) ? sanitize_text_field( wp_unslash( $_GET['s'] ) ) : '';
	$stage_filter = isset( $_GET['stage'] ) ? sanitize_key( wp_unslash( $_GET['stage'] ) ) : '';
	$paged        = max( 1, absint( $_GET['paged'] ?? 1 ) );
	$per_page     = 20;
	$offset       = ( $paged - 1 ) * $per_page;

	$stages = array(
		'new_lead'       => 'سرنخ جدید',
		'contacted'      => 'تماس گرفته شد',
		'awaiting_docs'  => 'در انتظار مدارک',
		'published_free' => 'انتشار رایگان',
		'upsell_pitched' => 'پیشنهاد VIP',
		'active_vip'     => 'مشتری VIP فعال',
		'rejected'       => 'رد شده',
	);

	$where_parts = array( '1=1' );
	$params      = array();
	if ( '' !== $search ) {
		$like          = '%' . $wpdb->esc_like( $search ) . '%';
		$where_parts[] = '(business_name LIKE %s OR owner_name LIKE %s OR phone LIKE %s)';
		$params[]      = $like;
		$params[]      = $like;
		$params[]      = $like;
	}
	if ( '' !== $stage_filter && isset( $stages[ $stage_filter ] ) ) {
		$where_parts[] = 'crm_stage = %s';
		$params[]      = $stage_filter;
	}
	$where_sql = implode( ' AND ', $where_parts );

	$count_sql = "SELECT COUNT(*) FROM {$t['leads']} WHERE {$where_sql}";
	$total     = empty( $params )
		? (int) $wpdb->get_var( $count_sql )
		: (int) $wpdb->get_var( $wpdb->prepare( $count_sql, ...$params ) );

	$query_sql     = "SELECT * FROM {$t['leads']} WHERE {$where_sql} ORDER BY id DESC LIMIT %d OFFSET %d";
	$query_params  = array_merge( $params, array( $per_page, $offset ) );
	$leads         = $wpdb->get_results( $wpdb->prepare( $query_sql, ...$query_params ) );
	$total_pages   = max( 1, (int) ceil( $total / $per_page ) );
	?>
	<div class="wrap">
		<h1>سرنخ‌ها و پایپ‌لاین فروش (CRM Pipeline)</h1>
		<?php kojaqom_admin_show_notice(); ?>

		<form method="get" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:14px 0;">
			<input type="hidden" name="page" value="kojaqom-crm-leads" />
			<input type="search" name="s" value="<?php echo esc_attr( $search ); ?>" placeholder="جستجو بر اساس نام مکان، مالک یا تلفن..." class="regular-text" />
			<select name="stage">
				<option value="">همه مراحل CRM</option>
				<?php foreach ( $stages as $sk => $sl ) : ?>
					<option value="<?php echo esc_attr( $sk ); ?>" <?php selected( $stage_filter, $sk ); ?>><?php echo esc_html( $sl ); ?></option>
				<?php endforeach; ?>
			</select>
			<button type="submit" class="button">فیلتر</button>
			<?php if ( '' !== $search || '' !== $stage_filter ) : ?>
				<a class="button" href="<?php echo esc_url( admin_url( 'admin.php?page=kojaqom-crm-leads' ) ); ?>">حذف فیلتر</a>
			<?php endif; ?>
			<span style="margin-right:auto;color:#64748b;">مجموع: <?php echo esc_html( number_format_i18n( $total ) ); ?> سرنخ</span>
		</form>

		<form id="kq-bulk-leads-form" method="post" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:10px 0;">
			<?php wp_nonce_field( 'kojaqom_bulk_leads_nonce' ); ?>
			<input type="hidden" name="kojaqom_admin_action" value="bulk_leads" />
			<select name="bulk_op">
				<option value="">اقدام گروهی برای موارد انتخاب‌شده...</option>
				<option value="set_contacted">تغییر مرحله به «تماس گرفته شد»</option>
				<option value="set_rejected">انتقال به وضعیت «رد شده»</option>
				<option value="delete_selected">حذف گروهی سرنخ‌های انتخاب‌شده</option>
			</select>
			<button type="submit" class="button">اعمال اقدام گروهی</button>
		</form>

		<table class="wp-list-table widefat fixed striped">
			<thead><tr><th style="width:72px;">انتخاب / #</th><th>مکان و مالک</th><th style="width:120px;">تلفن و تاریخ</th><th>جزئیات CRM و مرحله</th><th style="width:170px;">عملیات</th></tr></thead>
			<tbody>
				<?php if ( empty( $leads ) ) : ?>
					<tr><td colspan="5">هیچ سرنخی با این فیلتر یافت نشد.</td></tr>
				<?php else : foreach ( $leads as $lead ) : ?>
					<tr>
						<td>
							<label style="display:inline-flex;align-items:center;gap:6px;">
								<input type="checkbox" form="kq-bulk-leads-form" name="lead_ids[]" value="<?php echo esc_attr( (string) $lead->id ); ?>" />
								<span>#<?php echo esc_html( (string) $lead->id ); ?></span>
							</label>
						</td>
						<td>
							<strong><?php echo esc_html( $lead->business_name ); ?></strong>
							<?php if ( 'online_business' === (string) $lead->place_type ) : ?>
								<span style="display:inline-block;padding:1px 6px;border-radius:6px;background:#e0e7ff;color:#3730a3;font-size:11px;font-weight:700;margin-right:4px;">کسب‌وکار آنلاین</span>
							<?php endif; ?>
							<div><?php echo esc_html( $lead->owner_name ); ?></div>
							<small><?php echo esc_html( $lead->address ); ?></small>
							<?php if ( ! empty( $lead->delivery_scope ) || ! empty( $lead->website ) || ! empty( $lead->instagram ) || ! empty( $lead->eitaa ) || ! empty( $lead->telegram ) ) : ?>
								<div style="margin-top:4px;font-size:11px;color:#475569;display:flex;flex-wrap:wrap;gap:6px;">
									<?php if ( ! empty( $lead->delivery_scope ) ) : ?><span><?php echo esc_html( kojaqom_label( 'delivery_scope', (string) $lead->delivery_scope ) ); ?></span><?php endif; ?>
									<?php if ( ! empty( $lead->website ) ) : ?><span dir="ltr">🌐 <?php echo esc_html( (string) $lead->website ); ?></span><?php endif; ?>
									<?php if ( ! empty( $lead->instagram ) ) : ?><span dir="ltr">IG: @<?php echo esc_html( ltrim( (string) $lead->instagram, '@' ) ); ?></span><?php endif; ?>
									<?php if ( ! empty( $lead->eitaa ) ) : ?><span dir="ltr">Eitaa: @<?php echo esc_html( ltrim( (string) $lead->eitaa, '@' ) ); ?></span><?php endif; ?>
									<?php if ( ! empty( $lead->telegram ) ) : ?><span dir="ltr">TG: @<?php echo esc_html( ltrim( (string) $lead->telegram, '@' ) ); ?></span><?php endif; ?>
								</div>
							<?php endif; ?>
						</td>
						<td>
							<div dir="ltr"><?php echo esc_html( $lead->phone ); ?></div>
							<small><?php echo esc_html( kojaqom_jdate( (string) $lead->created_at ) ); ?></small>
						</td>
						<td>
							<div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-bottom:6px;">
								<span style="display:inline-block;padding:2px 8px;border-radius:6px;background:#f0fdfa;color:#0f766e;font-weight:600;font-size:12px;"><?php echo esc_html( $stages[ (string) $lead->crm_stage ] ?? (string) $lead->crm_stage ); ?></span>
								<small>اولویت: <strong><?php echo esc_html( (string) $lead->priority_score ); ?></strong></small>
								<?php if ( ! empty( $lead->estimated_value ) ) : ?>
									<small>• ارزش: <?php echo esc_html( number_format_i18n( (int) $lead->estimated_value ) ); ?> ت</small>
								<?php endif; ?>
								<?php if ( ! empty( $lead->assigned_to ) ) : ?>
									<small>• مسئول: <?php echo esc_html( (string) $lead->assigned_to ); ?></small>
								<?php endif; ?>
								<?php if ( ! empty( $lead->next_followup ) ) : ?>
									<small>• پیگیری: <?php echo esc_html( kojaqom_jdate( (string) $lead->next_followup ) ); ?></small>
								<?php endif; ?>
							</div>
							<details>
								<summary style="cursor:pointer;color:#0f766e;font-size:12px;font-weight:600;">ویرایش مرحله و جزئیات CRM ▾</summary>
								<form method="post" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:6px;align-items:center;margin-top:8px;padding:10px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:6px;">
									<?php wp_nonce_field( 'kojaqom_lead_details_nonce' ); ?>
									<input type="hidden" name="kojaqom_admin_action" value="update_lead_details" />
									<input type="hidden" name="lead_id" value="<?php echo esc_attr( (string) $lead->id ); ?>" />
									<select name="crm_stage" title="مرحله CRM">
										<?php foreach ( $stages as $sk => $sl ) : ?>
											<option value="<?php echo esc_attr( $sk ); ?>" <?php selected( $lead->crm_stage, $sk ); ?>><?php echo esc_html( $sl ); ?></option>
										<?php endforeach; ?>
									</select>
									<input type="number" name="priority_score" min="0" max="100" value="<?php echo esc_attr( (string) $lead->priority_score ); ?>" placeholder="امتیاز (0-100)" title="امتیاز اولویت (۰ تا ۱۰۰)" />
									<input type="number" name="estimated_value" min="0" value="<?php echo esc_attr( (string) $lead->estimated_value ); ?>" placeholder="ارزش (تومان)" title="ارزش تخمینی (تومان)" />
									<input type="text" name="assigned_to" value="<?php echo esc_attr( (string) $lead->assigned_to ); ?>" placeholder="کارشناس مسئول" title="کارشناس مسئول" />
									<input type="date" name="next_followup" value="<?php echo esc_attr( (string) $lead->next_followup ); ?>" title="تاریخ پیگیری بعدی" />
									<input type="text" name="rejection_reason" value="<?php echo esc_attr( (string) $lead->rejection_reason ); ?>" placeholder="علت رد (در صورت رد)" title="علت رد" />
									<button type="submit" class="button button-small button-primary">ذخیره تغییرات</button>
								</form>
							</details>
						</td>
						<td>
							<?php if ( empty( $lead->created_place_id ) ) : ?>
								<form method="post" style="margin-bottom:6px;">
									<?php wp_nonce_field( 'kojaqom_convert_lead_nonce' ); ?>
									<input type="hidden" name="kojaqom_admin_action" value="convert_lead" />
									<input type="hidden" name="lead_id" value="<?php echo esc_attr( (string) $lead->id ); ?>" />
									<button type="submit" class="button button-small button-primary">انتشار به عنوان مکان</button>
								</form>
							<?php else : ?>
								<p style="margin:0 0 6px;"><a class="button button-small" href="<?php echo esc_url( get_edit_post_link( (int) $lead->created_place_id ) ?: '#' ); ?>">ویرایش مکان #<?php echo esc_html( (string) $lead->created_place_id ); ?></a></p>
							<?php endif; ?>
							<form method="post" onsubmit="return confirm('آیا از حذف این سرنخ اطمینان دارید؟');">
								<?php wp_nonce_field( 'kojaqom_delete_lead_nonce' ); ?>
								<input type="hidden" name="kojaqom_admin_action" value="delete_lead" />
								<input type="hidden" name="lead_id" value="<?php echo esc_attr( (string) $lead->id ); ?>" />
								<button type="submit" class="button button-small button-link-delete">حذف سرنخ</button>
							</form>
						</td>
					</tr>
				<?php endforeach; endif; ?>
			</tbody>
		</table>

		<?php if ( $total_pages > 1 ) : ?>
			<div class="tablenav"><div class="tablenav-pages">
				<?php for ( $i = 1; $i <= $total_pages; $i++ ) :
					$url = add_query_arg( array( 'page' => 'kojaqom-crm-leads', 's' => $search, 'stage' => $stage_filter, 'paged' => $i ), admin_url( 'admin.php' ) );
					?>
					<a class="button <?php echo $i === $paged ? 'button-primary' : ''; ?>" href="<?php echo esc_url( $url ); ?>"><?php echo esc_html( kojaqom_fa_digits( (string) $i ) ); ?></a>
				<?php endfor; ?>
			</div></div>
		<?php endif; ?>
	</div>
	<?php
}

/**
 * 3. Business Owners & Branches Management (Search, Pagination, Full Edit & Delete).
 */
function kojaqom_admin_render_owners(): void {
	if ( ! current_user_can( 'kojaqom_manage_owners' ) ) {
		wp_die( 'دسترسی غیرمجاز' );
	}
	global $wpdb;
	$t        = kojaqom_get_tables();
	$search       = isset( $_GET['s'] ) ? sanitize_text_field( wp_unslash( $_GET['s'] ) ) : '';
	$only_blocked = ! empty( $_GET['blocked'] );
	$paged        = max( 1, absint( $_GET['paged'] ?? 1 ) );
	$per_page     = 20;
	$offset       = ( $paged - 1 ) * $per_page;
	$blocked_cnt  = (int) $wpdb->get_var( "SELECT COUNT(*) FROM {$t['owners']} WHERE is_blocked = 1" );

	$o_where  = array( '1=1' );
	$o_params = array();
	if ( $only_blocked ) {
		$o_where[] = 'is_blocked = 1';
	}
	if ( '' !== $search ) {
		$like      = '%' . $wpdb->esc_like( $search ) . '%';
		$o_where[] = '(name LIKE %s OR brand_name LIKE %s OR phone LIKE %s)';
		$o_params[] = $like;
		$o_params[] = $like;
		$o_params[] = $like;
	}
	$o_where_sql = implode( ' AND ', $o_where );
	$total       = empty( $o_params )
		? (int) $wpdb->get_var( "SELECT COUNT(*) FROM {$t['owners']} WHERE {$o_where_sql}" )
		: (int) $wpdb->get_var( $wpdb->prepare( "SELECT COUNT(*) FROM {$t['owners']} WHERE {$o_where_sql}", ...$o_params ) );
	$owners      = $wpdb->get_results(
		$wpdb->prepare(
			"SELECT * FROM {$t['owners']} WHERE {$o_where_sql} ORDER BY is_blocked DESC, id DESC LIMIT %d OFFSET %d",
			...array_merge( $o_params, array( $per_page, $offset ) )
		)
	);

	$total_pages  = max( 1, (int) ceil( $total / $per_page ) );
	$b_search     = isset( $_GET['bs'] ) ? sanitize_text_field( wp_unslash( $_GET['bs'] ) ) : '';
	$b_paged      = max( 1, absint( $_GET['bpaged'] ?? 1 ) );
	$b_pp         = 20;
	$b_offset     = ( $b_paged - 1 ) * $b_pp;
	if ( '' !== $b_search ) {
		$blike    = '%' . $wpdb->esc_like( $b_search ) . '%';
		$b_total  = (int) $wpdb->get_var( $wpdb->prepare( "SELECT COUNT(*) FROM {$t['branches']} WHERE title LIKE %s OR address LIKE %s OR phone LIKE %s", $blike, $blike, $blike ) );
		$branches = $wpdb->get_results( $wpdb->prepare( "SELECT * FROM {$t['branches']} WHERE title LIKE %s OR address LIKE %s OR phone LIKE %s ORDER BY id DESC LIMIT %d OFFSET %d", $blike, $blike, $blike, $b_pp, $b_offset ) );
	} else {
		$b_total  = (int) $wpdb->get_var( "SELECT COUNT(*) FROM {$t['branches']}" );
		$branches = $wpdb->get_results( $wpdb->prepare( "SELECT * FROM {$t['branches']} ORDER BY id DESC LIMIT %d OFFSET %d", $b_pp, $b_offset ) );
	}
	$b_pages    = max( 1, (int) ceil( $b_total / $b_pp ) );
	$wp_users   = get_users( array( 'number' => 250, 'fields' => array( 'ID', 'display_name', 'user_login' ) ) );
	$wp_u_map   = array();
	foreach ( $wp_users as $wu ) {
		$wp_u_map[ (int) $wu->ID ] = (string) $wu->user_login;
	}
	$all_owners_opt = (array) $wpdb->get_results( "SELECT id, name, brand_name, phone, wp_user_id FROM {$t['owners']} ORDER BY id DESC LIMIT 400" );
	$all_places_adm = get_posts(
		array(
			'post_type'      => 'kojaqom_place',
			'post_status'    => array( 'publish', 'pending', 'draft' ),
			'posts_per_page' => 500,
			'orderby'        => 'title',
			'order'          => 'ASC',
		)
	);
	$unassigned_places = array();
	$places_by_owner   = array();
	foreach ( $all_places_adm as $pl_adm ) {
		$p_oid = (int) get_post_meta( $pl_adm->ID, '_kojaqom_owner_id', true );
		if ( $p_oid <= 0 ) {
			$unassigned_places[] = $pl_adm;
		} else {
			if ( ! isset( $places_by_owner[ $p_oid ] ) ) {
				$places_by_owner[ $p_oid ] = array();
			}
			$places_by_owner[ $p_oid ][] = $pl_adm;
		}
	}
	?>
	<div class="wrap">
		<h1>صاحبان کسب‌وکار و مدیریت شعب</h1>
		<?php kojaqom_admin_show_notice(); ?>

		<?php if ( ! empty( $unassigned_places ) ) : ?>
			<div class="card" style="max-width:960px;margin-bottom:20px;border-right:4px solid #0f766e;">
				<h2>اتصال بعدی پنل مالک به کسب‌وکارهای ثبت‌شده توسط ادمین (<?php echo esc_html( number_format_i18n( count( $unassigned_places ) ) ); ?> مورد بدون پنل)</h2>
				<p class="description">کسب‌وکارهایی که قبلاً توسط ادمین ثبت شده‌اند و هنوز صاحب کسب‌وکار یا پنل متصل ندارند، در فهرست زیر هستند. هر زمان مالک آن کسب‌وکار درخواست پنل داد، می‌توانید به یک پرونده مالک موجود متصل کنید یا فوراً پرونده و حساب پنل جدید بسازید.</p>
				<form method="post" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:10px;align-items:end;margin-top:10px;">
					<?php wp_nonce_field( 'kojaqom_attach_place_nonce' ); ?>
					<input type="hidden" name="kojaqom_admin_action" value="attach_place_to_owner" />
					<div>
						<label style="display:block;font-weight:600;margin-bottom:4px;">۱. انتخاب کسب‌وکار بدون مالک *</label>
						<select name="place_id" required style="width:100%;">
							<option value="">— انتخاب کسب‌وکار —</option>
							<?php foreach ( $unassigned_places as $upl ) :
								$u_on = 'online_business' === (string) get_post_meta( $upl->ID, '_kojaqom_place_type', true );
								?>
								<option value="<?php echo esc_attr( (string) $upl->ID ); ?>"><?php echo esc_html( get_the_title( $upl ) . ( $u_on ? ' (آنلاین)' : ' (حضوری)' ) ); ?></option>
							<?php endforeach; ?>
						</select>
					</div>
					<div>
						<label style="display:block;font-weight:600;margin-bottom:4px;">۲. اتصال به مالک موجود (اختیاری)</label>
						<select name="owner_id" style="width:100%;">
							<option value="0">— یا ایجاد مالک و پنل جدید در فیلدهای کناری —</option>
							<?php foreach ( $all_owners_opt as $ao ) : ?>
								<option value="<?php echo esc_attr( (string) $ao->id ); ?>"><?php echo esc_html( '#' . $ao->id . ' — ' . $ao->name . ( $ao->brand_name ? ' (' . $ao->brand_name . ')' : '' ) . ' — ' . $ao->phone ); ?></option>
							<?php endforeach; ?>
						</select>
					</div>
					<div>
						<label style="display:block;font-weight:600;margin-bottom:4px;">یا نام مالک جدید</label>
						<input type="text" name="new_owner_name" placeholder="مثلاً: علی محمدی" style="width:100%;" />
					</div>
					<div>
						<label style="display:block;font-weight:600;margin-bottom:4px;">شماره موبایل مالک جدید</label>
						<input type="text" name="new_owner_phone" dir="ltr" placeholder="0912xxxxxxx" style="width:100%;" />
					</div>
					<div>
						<label style="display:block;margin-bottom:6px;"><input type="checkbox" name="auto_provision_portal" value="1" checked /> در صورت نبودن حساب پنل، خودکار ساخته شود</label>
						<button type="submit" class="button button-primary">اتصال کسب‌وکار به پنل مالک</button>
					</div>
				</form>
			</div>
		<?php endif; ?>

		<div class="card" style="max-width:820px;margin-bottom:20px;">
			<h2>افزودن پرونده صاحب کسب‌وکار جدید</h2>
			<form method="post">
				<?php wp_nonce_field( 'kojaqom_create_owner_nonce' ); ?>
				<input type="hidden" name="kojaqom_admin_action" value="create_owner" />
				<table class="form-table">
					<tr><th>نام و نام خانوادگی *</th><td><input type="text" name="name" required class="regular-text" /></td></tr>
					<tr><th>نام برند / مجموعه</th><td><input type="text" name="brand_name" class="regular-text" /></td></tr>
					<tr><th>شماره تماس *</th><td><input type="text" name="phone" dir="ltr" required class="regular-text" /></td></tr>
					<tr><th>ایمیل</th><td><input type="email" name="email" dir="ltr" class="regular-text" /></td></tr>
					<tr><th>اتصال به کاربر وردپرس (پرتال)</th><td>
						<select name="wp_user_id">
							<option value="0">— بدون اتصال مستقیم —</option>
							<?php foreach ( $wp_users as $u ) : ?>
								<option value="<?php echo esc_attr( (string) $u->ID ); ?>"><?php echo esc_html( $u->display_name . ' (' . $u->user_login . ')' ); ?></option>
							<?php endforeach; ?>
						</select>
						<p style="margin:6px 0 0;"><label><input type="checkbox" name="auto_create_wp_user" value="1" checked /> در صورت انتخاب‌نکردن کاربر، حساب کاربری پنل کسب‌وکار به صورت خودکار ساخته شود</label></p>
					</td></tr>
					<tr><th>پکیج و انقضا</th><td>
						<select name="plan_type">
							<option value="free">رایگان (Free)</option>
							<option value="featured">برگزیده (Featured)</option>
							<option value="vip">ویژه (VIP)</option>
						</select>
						&nbsp; انقضا: <input type="date" name="plan_expires_at" />
						&nbsp;<label><input type="checkbox" name="verified" value="1" checked /> تاییدشده</label>
					</td></tr>
				</table>
				<?php submit_button( 'ثبت صاحب کسب‌وکار' ); ?>
			</form>
		</div>

		<?php
		$temp_hidden_cnt = (int) $wpdb->get_var(
			"SELECT COUNT(DISTINCT pm.post_id) FROM {$wpdb->postmeta} pm
			 INNER JOIN {$wpdb->posts} p ON p.ID = pm.post_id
			 WHERE p.post_type = 'kojaqom_place' AND p.post_status IN ('publish','pending','draft')
			   AND pm.meta_key = '_kojaqom_visibility_status' AND pm.meta_value = 'temp_hidden'"
		);
		$page_blocked_cnt = (int) $wpdb->get_var(
			"SELECT COUNT(DISTINCT pm.post_id) FROM {$wpdb->postmeta} pm
			 INNER JOIN {$wpdb->posts} p ON p.ID = pm.post_id
			 WHERE p.post_type = 'kojaqom_place' AND p.post_status IN ('publish','pending','draft')
			   AND pm.meta_key = '_kojaqom_visibility_status' AND pm.meta_value = 'page_blocked'"
		);
		?>
		<form method="get" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:14px 0;">
			<input type="hidden" name="page" value="kojaqom-crm-owners" />
			<input type="search" name="s" value="<?php echo esc_attr( $search ); ?>" placeholder="جستجوی مالک، برند یا شماره تلفن..." class="regular-text" />
			<button type="submit" class="button">جستجو</button>
			<a class="button <?php echo ! $only_blocked ? 'button-primary' : ''; ?>" href="<?php echo esc_url( admin_url( 'admin.php?page=kojaqom-crm-owners' ) ); ?>">همه مالکان</a>
			<a class="button <?php echo $only_blocked ? 'button-primary' : ''; ?>" href="<?php echo esc_url( admin_url( 'admin.php?page=kojaqom-crm-owners&blocked=1' ) ); ?>" style="<?php echo $blocked_cnt > 0 && ! $only_blocked ? 'color:#b91c1c;border-color:#fca5a5;' : ''; ?>">کسب‌وکارهای مسدودشده (<?php echo esc_html( number_format_i18n( $blocked_cnt ) ); ?>)</a>
			<a class="button" href="<?php echo esc_url( admin_url( 'edit.php?post_type=kojaqom_place&kq_vis_filter=temp_hidden' ) ); ?>" style="<?php echo $temp_hidden_cnt > 0 ? 'color:#b45309;border-color:#fcd34d;' : ''; ?>">👁 صفحات مخفی موقت (<?php echo esc_html( number_format_i18n( $temp_hidden_cnt ) ); ?>)</a>
			<a class="button" href="<?php echo esc_url( admin_url( 'edit.php?post_type=kojaqom_place&kq_vis_filter=page_blocked' ) ); ?>" style="<?php echo $page_blocked_cnt > 0 ? 'color:#991b1b;border-color:#fca5a5;' : ''; ?>">⛔ صفحات نمایشی مسدود (<?php echo esc_html( number_format_i18n( $page_blocked_cnt ) ); ?>)</a>
			<span style="margin-right:auto;color:#64748b;">مجموع: <?php echo esc_html( number_format_i18n( $total ) ); ?> مالک</span>
		</form>

		<h2>فهرست صاحبان کسب‌وکار</h2>
		<table class="wp-list-table widefat fixed striped" style="margin-bottom:24px;">
			<thead><tr><th style="width:50px;">#</th><th style="width:210px;">مالک و برند</th><th>وضعیت، کسب‌وکارهای متصل، پکیج و پنل</th><th style="width:80px;">حذف</th></tr></thead>
			<tbody>
				<?php foreach ( (array) $owners as $o ) :
					$exp_date    = $o->plan_expires_at ? substr( (string) $o->plan_expires_at, 0, 10 ) : '';
					$o_places    = $places_by_owner[ (int) $o->id ] ?? array();
					$o_wp_id     = (int) ( $o->wp_user_id ?? 0 );
					$o_wp_login  = $o_wp_id > 0 ? ( $wp_u_map[ $o_wp_id ] ?? ( 'کاربر #' . $o_wp_id ) ) : '';
					$o_blocked   = ! empty( $o->is_blocked );
					$o_v_note    = trim( (string) ( $o->internal_violation_note ?? '' ) );
					$o_pub_msg   = trim( (string) ( $o->public_block_notice ?? '' ) );
					$o_blk_by    = ! empty( $o->blocked_by ) ? ( $wp_u_map[ (int) $o->blocked_by ] ?? ( 'ادمین #' . (int) $o->blocked_by ) ) : '';
					?>
					<tr style="<?php echo $o_blocked ? 'background:#fef2f2;' : ''; ?>">
						<td>#<?php echo esc_html( (string) $o->id ); ?></td>
						<td>
							<strong><?php echo esc_html( $o->name ); ?></strong>
							<?php if ( $o->brand_name ) : ?><div><small><?php echo esc_html( $o->brand_name ); ?></small></div><?php endif; ?>
							<div dir="ltr"><small><?php echo esc_html( $o->phone ); ?></small></div>
							<?php if ( $o_blocked ) : ?>
								<div style="margin-top:4px;"><span style="display:inline-block;padding:2px 7px;border-radius:6px;background:#dc2626;color:#fff;font-size:11px;font-weight:700;">🚫 مسدود (پنل قفل / تیکت باز)</span></div>
							<?php endif; ?>
						</td>
						<td>
							<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:6px;">
								<span style="display:inline-block;padding:2px 8px;border-radius:6px;background:#f0fdfa;color:#0f766e;font-weight:600;font-size:12px;"><?php echo esc_html( kojaqom_label( 'plan', (string) $o->plan_type ) ); ?></span>
								<?php if ( $o->plan_expires_at ) : ?><small>انقضا: <?php echo esc_html( kojaqom_jdate( (string) $o->plan_expires_at ) ); ?></small><?php endif; ?>
								<small><?php echo ! empty( $o->verified ) ? '✓ تاییدشده' : 'در انتظار تایید'; ?></small>
								<?php if ( $o_blocked ) : ?>
									<small style="color:#b91c1c;font-weight:700;">• پنل قفل به دلیل تخلف (بخش تیکت باز است)</small>
								<?php elseif ( $o_wp_id > 0 && ( ! isset( $o->portal_enabled ) || ! empty( $o->portal_enabled ) ) ) : ?>
									<small style="color:#0f766e;font-weight:600;">• پنل متصل (<?php echo esc_html( $o_wp_login ); ?>)</small>
								<?php else : ?>
									<small style="color:#b45309;font-weight:600;">• بدون حساب پنل فعال</small>
									<form method="post" style="display:inline;">
										<?php wp_nonce_field( 'kojaqom_provision_owner_portal_nonce' ); ?>
										<input type="hidden" name="kojaqom_admin_action" value="provision_owner_portal" />
										<input type="hidden" name="owner_id" value="<?php echo esc_attr( (string) $o->id ); ?>" />
										<button type="submit" class="button button-small button-primary">ساخت و فعال‌سازی پنل</button>
									</form>
								<?php endif; ?>
							</div>

							<?php if ( $o_blocked || '' !== $o_v_note ) : ?>
								<div style="margin:6px 0 8px;padding:8px 10px;background:#fff1f2;border:1px solid #fecdd3;border-right:4px solid #dc2626;border-radius:6px;">
									<div style="font-weight:700;color:#991b1b;font-size:12px;">
										🔒 پیام محرمانه تخلف (فقط قابل مشاهده برای ادمین‌ها و اپراتورها — به مالک نمایش داده نمی‌شود)
										<?php if ( '' !== $o_blk_by || ! empty( $o->blocked_at ) ) : ?>
											<span style="font-weight:400;color:#7f1d1d;">
												— ثبت توسط <?php echo esc_html( $o_blk_by ?: 'مدیریت' ); ?>
												<?php if ( ! empty( $o->blocked_at ) ) : ?>
													در <?php echo esc_html( kojaqom_jdate( (string) $o->blocked_at, true ) ); ?>
												<?php endif; ?>
											</span>
										<?php endif; ?>
									</div>
									<div style="margin-top:4px;font-size:12.5px;color:#450a0a;white-space:pre-line;"><?php echo esc_html( '' !== $o_v_note ? $o_v_note : 'دلیل تخلف محرمانه‌ای ثبت نشده است.' ); ?></div>
								</div>
							<?php endif; ?>

							<?php if ( ! empty( $o_places ) ) : ?>
								<div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px;">
									<?php foreach ( $o_places as $opl ) :
										$opl_vis = function_exists( 'kojaqom_get_place_visibility_status' ) ? kojaqom_get_place_visibility_status( (int) $opl->ID ) : 'public';
										?>
										<span style="display:inline-flex;align-items:center;gap:5px;padding:3px 8px;background:<?php echo 'page_blocked' === $opl_vis ? '#fff1f2' : ( 'temp_hidden' === $opl_vis ? '#fffbeb' : '#f1f5f9' ); ?>;border:1px solid <?php echo 'page_blocked' === $opl_vis ? '#fecdd3' : ( 'temp_hidden' === $opl_vis ? '#fde68a' : '#cbd5e1' ); ?>;border-radius:6px;font-size:12px;">
											<a href="<?php echo esc_url( get_edit_post_link( $opl->ID ) ?: '#' ); ?>"><?php echo esc_html( get_the_title( $opl ) ); ?></a>
											<?php if ( 'page_blocked' === $opl_vis ) : ?>
												<span style="padding:0 5px;border-radius:4px;background:#dc2626;color:#fff;font-size:10px;font-weight:700;">⛔ صفحه مسدود</span>
											<?php elseif ( 'temp_hidden' === $opl_vis ) : ?>
												<span style="padding:0 5px;border-radius:4px;background:#d97706;color:#fff;font-size:10px;font-weight:700;">👁 مخفی موقت</span>
											<?php endif; ?>
											<form method="post" style="display:inline-flex;align-items:center;gap:3px;margin:0;">
												<?php wp_nonce_field( 'kojaqom_set_place_vis_nonce' ); ?>
												<input type="hidden" name="kojaqom_admin_action" value="set_place_visibility" />
												<input type="hidden" name="place_id" value="<?php echo esc_attr( (string) $opl->ID ); ?>" />
												<select name="visibility_status" style="font-size:11px;min-height:22px;padding:0 4px;" title="وضعیت نمایش صفحه عمومی (مستقل از پنل مالک)">
													<option value="public" <?php selected( $opl_vis, 'public' ); ?>>عمومی</option>
													<option value="temp_hidden" <?php selected( $opl_vis, 'temp_hidden' ); ?>>مخفی موقت</option>
													<option value="page_blocked" <?php selected( $opl_vis, 'page_blocked' ); ?>>مسدودی صفحه</option>
												</select>
												<button type="submit" class="button button-small" style="min-height:22px;line-height:20px;padding:0 6px;font-size:11px;">اعمال</button>
											</form>
											<form method="post" style="display:inline;margin:0;" onsubmit="return confirm('اتصال این کسب‌وکار از مالک جدا شود؟');">
												<?php wp_nonce_field( 'kojaqom_detach_place_nonce' ); ?>
												<input type="hidden" name="kojaqom_admin_action" value="detach_place_from_owner" />
												<input type="hidden" name="place_id" value="<?php echo esc_attr( (string) $opl->ID ); ?>" />
												<button type="submit" title="قطع اتصال" style="border:none;background:none;color:#dc2626;cursor:pointer;padding:0 2px;font-weight:700;">×</button>
											</form>
										</span>
									<?php endforeach; ?>
								</div>
							<?php else : ?>
								<div style="margin-bottom:6px;"><small style="color:#64748b;">هنوز کسب‌وکاری به این پرونده متصل نشده است.</small></div>
							<?php endif; ?>

							<div style="display:flex;flex-wrap:wrap;gap:12px;align-items:flex-start;">
								<details style="flex:1 1 320px;">
									<summary style="cursor:pointer;color:#0f766e;font-size:12px;font-weight:600;">ویرایش پرونده، اتصال کسب‌وکار و تنظیمات پنل ▾</summary>
									<form method="post" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(135px,1fr));gap:6px;align-items:center;margin-top:8px;padding:10px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:6px;">
										<?php wp_nonce_field( 'kojaqom_update_owner_nonce' ); ?>
										<input type="hidden" name="kojaqom_admin_action" value="update_owner" />
										<input type="hidden" name="owner_id" value="<?php echo esc_attr( (string) $o->id ); ?>" />
										<input type="text" name="name" value="<?php echo esc_attr( (string) $o->name ); ?>" placeholder="نام مالک" title="نام مالک" />
										<input type="text" name="brand_name" value="<?php echo esc_attr( (string) $o->brand_name ); ?>" placeholder="نام برند" title="نام برند" />
										<input type="text" name="phone" dir="ltr" value="<?php echo esc_attr( (string) $o->phone ); ?>" placeholder="تلفن" title="شماره تماس" />
										<input type="email" name="email" dir="ltr" value="<?php echo esc_attr( (string) $o->email ); ?>" placeholder="ایمیل" title="ایمیل" />
										<select name="plan_type" title="پکیج (روی مکان‌های متصل همگام می‌شود)">
											<option value="free" <?php selected( $o->plan_type, 'free' ); ?>><?php echo esc_html( kojaqom_label( 'plan', 'free' ) ); ?></option>
											<option value="featured" <?php selected( $o->plan_type, 'featured' ); ?>><?php echo esc_html( kojaqom_label( 'plan', 'featured' ) ); ?></option>
											<option value="vip" <?php selected( $o->plan_type, 'vip' ); ?>><?php echo esc_html( kojaqom_label( 'plan', 'vip' ) ); ?></option>
										</select>
										<input type="date" name="plan_expires_at" value="<?php echo esc_attr( $exp_date ); ?>" title="تاریخ انقضای پکیج" />
										<select name="wp_user_id" title="کاربر وردپرس متصل">
											<option value="0">— کاربر WP —</option>
											<?php foreach ( $wp_users as $u ) : ?>
												<option value="<?php echo esc_attr( (string) $u->ID ); ?>" <?php selected( (int) $o->wp_user_id, (int) $u->ID ); ?>><?php echo esc_html( $u->user_login ); ?></option>
											<?php endforeach; ?>
										</select>
										<input type="text" name="notes" value="<?php echo esc_attr( (string) ( $o->notes ?? '' ) ); ?>" placeholder="یادداشت داخلی CRM" title="یادداشت داخلی CRM" />
										<label><input type="checkbox" name="verified" value="1" <?php checked( ! empty( $o->verified ) ); ?> /> تاییدشده</label>
										<label><input type="checkbox" name="portal_enabled" value="1" <?php checked( ! isset( $o->portal_enabled ) || ! empty( $o->portal_enabled ) ); ?> /> پرتال فعال</label>
										<button type="submit" class="button button-small button-primary">ذخیره تغییرات</button>
									</form>

									<form method="post" style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-top:8px;padding:8px 10px;background:#f0fdfa;border:1px solid #99f6e4;border-radius:6px;">
										<?php wp_nonce_field( 'kojaqom_attach_place_nonce' ); ?>
										<input type="hidden" name="kojaqom_admin_action" value="attach_place_to_owner" />
										<input type="hidden" name="owner_id" value="<?php echo esc_attr( (string) $o->id ); ?>" />
										<input type="hidden" name="auto_provision_portal" value="1" />
										<strong style="font-size:12px;">اتصال کسب‌وکار موجود به این مالک:</strong>
										<select name="place_id" required style="max-width:280px;">
											<option value="">— انتخاب کسب‌وکار —</option>
											<?php foreach ( $all_places_adm as $pl_opt ) :
												$po = (int) get_post_meta( $pl_opt->ID, '_kojaqom_owner_id', true );
												if ( $po === (int) $o->id ) {
													continue;
												}
												?>
												<option value="<?php echo esc_attr( (string) $pl_opt->ID ); ?>"><?php echo esc_html( get_the_title( $pl_opt ) . ( 0 === $po ? ' [بدون مالک]' : ' [مالک #' . $po . ']' ) ); ?></option>
											<?php endforeach; ?>
										</select>
										<button type="submit" class="button button-small">اتصال به این مالک</button>
									</form>
								</details>

								<details style="flex:1 1 300px;">
									<summary style="cursor:pointer;color:#b91c1c;font-size:12px;font-weight:700;">
										<?php echo $o_blocked ? '🔓 رفع مسدودیت / ویرایش پیام محرمانه تخلف ▾' : '🚫 بلاک کردن کسب‌وکار متخلف و ثبت پیام محرمانه ▾'; ?>
									</summary>
									<form method="post" style="margin-top:8px;padding:10px;background:#fff1f2;border:1px solid #fecdd3;border-radius:6px;">
										<?php wp_nonce_field( 'kojaqom_block_owner_nonce' ); ?>
										<input type="hidden" name="kojaqom_admin_action" value="block_owner" />
										<input type="hidden" name="owner_id" value="<?php echo esc_attr( (string) $o->id ); ?>" />
										<label style="display:block;font-weight:600;font-size:12px;color:#991b1b;margin-bottom:4px;">پیام محرمانه دلیل تخلف (فقط برای ادمین‌ها و اپراتورها — هرگز به مالک نشان داده نمی‌شود):</label>
										<textarea name="internal_violation_note" rows="3" style="width:100%;margin-bottom:6px;" placeholder="شرح تخلف، گزارش مشتری، شماره پرونده یا دستورالعمل داخلی برای اپراتورهای پشتیبانی..."><?php echo esc_textarea( $o_v_note ); ?></textarea>
										<label style="display:block;font-weight:600;font-size:12px;color:#334155;margin-bottom:4px;">پیام عمومی داخل پنل قفل‌شده مالک (اختیاری — غیرمحرمانه):</label>
										<input type="text" name="public_block_notice" style="width:100%;margin-bottom:8px;" value="<?php echo esc_attr( $o_pub_msg ); ?>" placeholder="خالی = پیام استاندارد قفل پنل و راهنمای ارسال تیکت" />
										<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
											<button type="submit" class="button button-small" style="background:#dc2626;border-color:#b91c1c;color:#fff;">
												<?php echo $o_blocked ? 'بروزرسانی پیام محرمانه و حفظ مسدودیت' : '🚫 بلاک کسب‌وکار و قفل پنل (تیکت باز)'; ?>
											</button>
										</div>
									</form>
									<?php if ( $o_blocked ) : ?>
										<form method="post" style="margin-top:6px;padding:8px 10px;background:#ecfdf5;border:1px solid #a7f3d0;border-radius:6px;display:flex;flex-wrap:wrap;gap:8px;align-items:center;">
											<?php wp_nonce_field( 'kojaqom_unblock_owner_nonce' ); ?>
											<input type="hidden" name="kojaqom_admin_action" value="unblock_owner" />
											<input type="hidden" name="owner_id" value="<?php echo esc_attr( (string) $o->id ); ?>" />
											<label style="font-size:12px;"><input type="checkbox" name="keep_internal_note" value="1" checked /> حفظ سابقه پیام محرمانه برای اپراتورها</label>
											<button type="submit" class="button button-small button-primary">🔓 رفع مسدودیت و بازگشایی پنل</button>
										</form>
									<?php endif; ?>
								</details>
							</div>
						</td>
						<td>
							<?php if ( (int) ( $o->wp_user_id ?? 0 ) > 0 ) : ?>
								<form method="post" style="margin-bottom:6px;" onsubmit="return confirm('تمام توکن‌ها و نشست‌های JWT این کاربر باطل می‌شود. ادامه می‌دهید؟');">
									<?php wp_nonce_field( 'kojaqom_revoke_owner_jwt_' . (int) $o->id ); ?>
									<input type="hidden" name="kojaqom_admin_action" value="revoke_owner_jwt" />
									<input type="hidden" name="owner_id" value="<?php echo esc_attr( (string) $o->id ); ?>" />
									<button type="submit" class="button button-small" title="لغو فوری تمام نشست‌های API و اپلیکیشن این مالک">لغو نشست‌های JWT</button>
								</form>
							<?php endif; ?>
							<form method="post" onsubmit="return confirm('با حذف این مالک، ارجاع مکان‌ها، شعب و کمپین‌های مرتبط نیز پاک‌سازی می‌شود. ادامه می‌دهید؟');">
								<?php wp_nonce_field( 'kojaqom_delete_owner_nonce' ); ?>
								<input type="hidden" name="kojaqom_admin_action" value="delete_owner" />
								<input type="hidden" name="owner_id" value="<?php echo esc_attr( (string) $o->id ); ?>" />
								<button type="submit" class="button button-small button-link-delete">حذف</button>
							</form>
						</td>
					</tr>
				<?php endforeach; ?>
			</tbody>
		</table>

		<?php if ( $total_pages > 1 ) : ?>
			<div class="tablenav" style="margin-bottom:20px;"><div class="tablenav-pages">
				<?php for ( $i = 1; $i <= $total_pages; $i++ ) :
					$url = add_query_arg( array( 'page' => 'kojaqom-crm-owners', 's' => $search, 'paged' => $i, 'bs' => $b_search, 'bpaged' => $b_paged ), admin_url( 'admin.php' ) );
					?>
					<a class="button <?php echo $i === $paged ? 'button-primary' : ''; ?>" href="<?php echo esc_url( $url ); ?>"><?php echo esc_html( kojaqom_fa_digits( (string) $i ) ); ?></a>
				<?php endfor; ?>
			</div></div>
		<?php endif; ?>

		<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px;">
			<h2 style="margin:0;">شعب ثبت‌شده (<?php echo esc_html( number_format_i18n( $b_total ) ); ?> شعبه)</h2>
			<form method="get" style="display:flex;gap:6px;align-items:center;">
				<input type="hidden" name="page" value="kojaqom-crm-owners" />
				<input type="hidden" name="s" value="<?php echo esc_attr( $search ); ?>" />
				<input type="search" name="bs" value="<?php echo esc_attr( $b_search ); ?>" placeholder="جستجوی عنوان یا نشانی شعبه..." />
				<button type="submit" class="button">فیلتر شعب</button>
			</form>
		</div>
		<table class="wp-list-table widefat fixed striped">
			<thead><tr><th style="width:55px;">#</th><th>عنوان شعبه</th><th>نشانی</th><th>تلفن</th><th>وضعیت</th><th>عملیات</th></tr></thead>
			<tbody>
				<?php if ( empty( $branches ) ) : ?>
					<tr><td colspan="6">شعبه‌ای یافت نشد.</td></tr>
				<?php else : foreach ( (array) $branches as $b ) : ?>
					<tr>
						<td>#<?php echo esc_html( (string) $b->id ); ?></td>
						<td><strong><?php echo esc_html( $b->title ); ?></strong></td>
						<td><?php echo esc_html( $b->address ); ?></td>
						<td dir="ltr"><?php echo esc_html( $b->phone ); ?></td>
						<td><?php echo esc_html( kojaqom_label( 'branch_status', (string) $b->status ) ); ?></td>
						<td>
							<?php if ( 'active' !== $b->status ) : ?>
								<form method="post" style="display:inline;">
									<?php wp_nonce_field( 'kojaqom_branch_action_nonce' ); ?>
									<input type="hidden" name="kojaqom_admin_action" value="approve_branch" />
									<input type="hidden" name="branch_id" value="<?php echo esc_attr( (string) $b->id ); ?>" />
									<button type="submit" class="button button-small button-primary">تایید</button>
								</form>
							<?php endif; ?>
							<?php if ( 'rejected' !== $b->status ) : ?>
								<form method="post" style="display:inline;">
									<?php wp_nonce_field( 'kojaqom_branch_action_nonce' ); ?>
									<input type="hidden" name="kojaqom_admin_action" value="reject_branch" />
									<input type="hidden" name="branch_id" value="<?php echo esc_attr( (string) $b->id ); ?>" />
									<button type="submit" class="button button-small">رد</button>
								</form>
							<?php endif; ?>
							<form method="post" style="display:inline;">
								<?php wp_nonce_field( 'kojaqom_branch_action_nonce' ); ?>
								<input type="hidden" name="kojaqom_admin_action" value="delete_branch" />
								<input type="hidden" name="branch_id" value="<?php echo esc_attr( (string) $b->id ); ?>" />
								<button type="submit" class="button button-small button-link-delete" onclick="return confirm('شعبه حذف شود؟');">حذف</button>
							</form>
						</td>
					</tr>
				<?php endforeach; endif; ?>
			</tbody>
		</table>
		<?php if ( $b_pages > 1 ) : ?>
			<div class="tablenav"><div class="tablenav-pages">
				<?php for ( $i = 1; $i <= $b_pages; $i++ ) :
					$url = add_query_arg( array( 'page' => 'kojaqom-crm-owners', 's' => $search, 'paged' => $paged, 'bs' => $b_search, 'bpaged' => $i ), admin_url( 'admin.php' ) );
					?>
					<a class="button <?php echo $i === $b_paged ? 'button-primary' : ''; ?>" href="<?php echo esc_url( $url ); ?>"><?php echo esc_html( kojaqom_fa_digits( (string) $i ) ); ?></a>
				<?php endfor; ?>
			</div></div>
		<?php endif; ?>
	</div>
	<?php
}

/**
 * 4. Support Tickets & Interactive Thread Reply (with Jalali dates).
 */
function kojaqom_admin_render_tickets(): void {
	if ( ! current_user_can( 'kojaqom_manage_tickets' ) ) {
		wp_die( 'دسترسی غیرمجاز' );
	}
	global $wpdb;
	$t             = kojaqom_get_tables();
	$search        = isset( $_GET['s'] ) ? sanitize_text_field( wp_unslash( $_GET['s'] ) ) : '';
	$status_filter = isset( $_GET['status'] ) ? sanitize_key( wp_unslash( $_GET['status'] ) ) : '';
	$cat_filter    = isset( $_GET['category'] ) ? sanitize_key( wp_unslash( $_GET['category'] ) ) : '';
	$paged         = max( 1, absint( $_GET['paged'] ?? 1 ) );
	$per_page      = 20;
	$offset        = ( $paged - 1 ) * $per_page;

	$where_parts = array( '1=1' );
	$params      = array();
	if ( '' !== $search ) {
		$like          = '%' . $wpdb->esc_like( $search ) . '%';
		$where_parts[] = '(subject LIKE %s OR category LIKE %s)';
		$params[]      = $like;
		$params[]      = $like;
	}
	if ( in_array( $status_filter, array( 'open', 'in_progress', 'answered', 'closed' ), true ) ) {
		$where_parts[] = 'status = %s';
		$params[]      = $status_filter;
	}
	if ( in_array( $cat_filter, array( 'violation_report', 'user_support', 'unblock_appeal', 'content_edit', 'blog_link_request', 'claim_ownership', 'billing', 'event_request', 'technical' ), true ) ) {
		$where_parts[] = 'category = %s';
		$params[]      = $cat_filter;
	}
	$where_sql   = implode( ' AND ', $where_parts );
	$count_sql   = "SELECT COUNT(*) FROM {$t['tickets']} WHERE {$where_sql}";
	$total       = empty( $params ) ? (int) $wpdb->get_var( $count_sql ) : (int) $wpdb->get_var( $wpdb->prepare( $count_sql, ...$params ) );
	$query_sql   = "SELECT * FROM {$t['tickets']} WHERE {$where_sql} ORDER BY id DESC LIMIT %d OFFSET %d";
	$tickets     = $wpdb->get_results( $wpdb->prepare( $query_sql, ...array_merge( $params, array( $per_page, $offset ) ) ) );
	$total_pages = max( 1, (int) ceil( $total / $per_page ) );

	$active_tid = isset( $_GET['ticket_id'] ) ? absint( $_GET['ticket_id'] ) : 0;
	$active_tk  = $active_tid > 0 ? $wpdb->get_row( $wpdb->prepare( "SELECT * FROM {$t['tickets']} WHERE id = %d", $active_tid ) ) : null;
	$messages   = $active_tk ? $wpdb->get_results( $wpdb->prepare( "SELECT * FROM {$t['ticket_messages']} WHERE ticket_id = %d ORDER BY id ASC", $active_tid ) ) : array();
	?>
	<div class="wrap">
		<h1>تیکت‌های اصناف و گزارش‌های اصلاح اطلاعات</h1>
		<?php kojaqom_admin_show_notice(); ?>

		<?php if ( $active_tk ) :
			$tk_owner_obj = ! empty( $active_tk->owner_id ) && function_exists( 'kojaqom_get_owner_by_id' )
				? kojaqom_get_owner_by_id( (int) $active_tk->owner_id )
				: null;
			$tk_blk_info  = ! empty( $active_tk->place_id ) && function_exists( 'kojaqom_get_place_confidential_block_info' )
				? kojaqom_get_place_confidential_block_info( (int) $active_tk->place_id )
				: null;
			$tk_is_blk    = ( $tk_owner_obj && ! empty( $tk_owner_obj->is_blocked ) ) || ( null !== $tk_blk_info );
			$tk_conf_note = '';
			if ( $tk_owner_obj && '' !== trim( (string) ( $tk_owner_obj->internal_violation_note ?? '' ) ) ) {
				$tk_conf_note = trim( (string) $tk_owner_obj->internal_violation_note );
			} elseif ( $tk_blk_info && '' !== trim( (string) ( $tk_blk_info['note'] ?? '' ) ) ) {
				$tk_conf_note = trim( (string) $tk_blk_info['note'] );
			}
			?>
			<div class="card" style="max-width:860px;margin-bottom:20px;">
				<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
					<h2 style="margin:0;">گفتگوی تیکت #<?php echo esc_html( (string) $active_tk->id ); ?> — <?php echo esc_html( $active_tk->subject ); ?></h2>
					<?php if ( ! empty( $active_tk->place_id ) ) : ?>
						<div style="display:flex;gap:6px;">
							<a class="button button-small" target="_blank" rel="noopener noreferrer" href="<?php echo esc_url( get_permalink( (int) $active_tk->place_id ) ?: '#' ); ?>">مشاهده مکان ↗</a>
							<a class="button button-small" href="<?php echo esc_url( get_edit_post_link( (int) $active_tk->place_id ) ?: '#' ); ?>">ویرایش مکان</a>
						</div>
					<?php endif; ?>
				</div>

				<?php if ( $tk_is_blk || '' !== $tk_conf_note ) : ?>
					<div style="margin:12px 0;padding:12px 14px;background:#fff1f2;border:1px solid #fecdd3;border-right:4px solid #dc2626;border-radius:8px;">
						<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
							<strong style="color:#991b1b;">
								🔒 <?php echo $tk_is_blk ? 'هشدار محرمانه: این کسب‌وکار مسدود (بلاک) است' : 'سابقه پیام محرمانه تخلف'; ?> (فقط قابل مشاهده برای ادمین‌ها و اپراتورها)
							</strong>
							<?php if ( $tk_owner_obj && ! empty( $tk_owner_obj->is_blocked ) && current_user_can( 'kojaqom_manage_owners' ) ) : ?>
								<form method="post" style="display:inline-flex;gap:6px;align-items:center;margin:0;">
									<?php wp_nonce_field( 'kojaqom_unblock_owner_nonce' ); ?>
									<input type="hidden" name="kojaqom_admin_action" value="unblock_owner" />
									<input type="hidden" name="owner_id" value="<?php echo esc_attr( (string) $tk_owner_obj->id ); ?>" />
									<input type="hidden" name="redirect_ticket_id" value="<?php echo esc_attr( (string) $active_tk->id ); ?>" />
									<input type="hidden" name="keep_internal_note" value="1" />
									<button type="submit" class="button button-small button-primary">🔓 رفع مسدودیت و بازگشایی پنل</button>
								</form>
							<?php endif; ?>
						</div>
						<p style="margin:6px 0 0;color:#450a0a;white-space:pre-line;"><?php echo esc_html( '' !== $tk_conf_note ? $tk_conf_note : 'پیام محرمانه‌ای ثبت نشده است.' ); ?></p>
					</div>
				<?php endif; ?>
				<?php
				$rep_uid  = ! empty( $active_tk->reporter_user_id ) ? (int) $active_tk->reporter_user_id : 0;
				$rep_user = $rep_uid > 0 ? get_userdata( $rep_uid ) : null;
				if ( 'violation_report' === (string) $active_tk->category && ! empty( $active_tk->place_id ) ) :
					?>
					<div style="margin:12px 0;padding:12px 14px;background:#fff7ed;border:1px solid #fed7aa;border-right:4px solid #ea580c;border-radius:8px;">
						<strong style="color:#9a3412;">⚠ گزارش تخلف ارسال‌شده توسط کاربر عادی (محرمانه — برای صاحب کسب‌وکار نمایش داده نمی‌شود)</strong>
						<p style="margin:6px 0 0;font-size:13px;color:#431407;">
							کسب‌وکار گزارش‌شده: <strong><?php echo esc_html( get_the_title( (int) $active_tk->place_id ) ); ?></strong>
							<?php if ( $rep_user instanceof WP_User ) : ?>
								— گزارش‌دهنده: <strong><?php echo esc_html( $rep_user->display_name ); ?></strong> (<?php echo esc_html( $rep_user->user_email ); ?>)
							<?php endif; ?>
						</p>
						<?php if ( ! $tk_is_blk && current_user_can( 'kojaqom_manage_owners' ) ) : ?>
							<form method="post" style="margin-top:10px;display:flex;flex-wrap:wrap;gap:8px;align-items:flex-end;">
								<?php wp_nonce_field( 'kojaqom_block_place_from_ticket_nonce' ); ?>
								<input type="hidden" name="kojaqom_admin_action" value="block_place_from_ticket" />
								<input type="hidden" name="ticket_id" value="<?php echo esc_attr( (string) $active_tk->id ); ?>" />
								<input type="hidden" name="place_id" value="<?php echo esc_attr( (string) $active_tk->place_id ); ?>" />
								<input type="text" name="internal_violation_note" class="regular-text" required placeholder="پیام محرمانه تخلف برای ادمین‌ها و اپراتورها *" value="<?php echo esc_attr( 'بر اساس تیکت گزارش تخلف #' . $active_tk->id . ': ' . $active_tk->subject ); ?>" />
								<input type="text" name="public_block_notice" class="regular-text" placeholder="پیام عمومی قفل پنل (اختیاری)" />
								<button type="submit" class="button" style="background:#dc2626;border-color:#b91c1c;color:#fff;">🚫 مسدود کردن کسب‌وکار و قفل پنل</button>
							</form>
						<?php endif; ?>
					</div>
				<?php endif; ?>

				<?php foreach ( (array) $messages as $m ) :
					$sender_role_lbl = 'admin' === $m->sender_role ? 'پشتیبانی کجاقم' : ( 'user' === $m->sender_role ? 'کاربر عادی (گزارش‌دهنده)' : 'کاربر / مالک' );
					?>
					<div style="padding:10px 12px;margin:8px 0;border-radius:8px;background:<?php echo 'admin' === $m->sender_role ? '#f0fdfa' : '#f8fafc'; ?>;border:1px solid #e2e8f0;">
						<strong><?php echo esc_html( $m->sender_name ); ?></strong>
						<small>(<?php echo esc_html( $sender_role_lbl ); ?> — <?php echo esc_html( kojaqom_jdate( (string) $m->created_at, true ) ); ?>)</small>
						<p style="margin:6px 0 0;white-space:pre-line;"><?php echo esc_html( $m->body ); ?></p>
					</div>
				<?php endforeach; ?>

				<?php
				$is_claim_ticket = ! empty( $active_tk->place_id )
					&& ( 'claim_ownership' === (string) $active_tk->category || 0 === strpos( (string) $active_tk->subject, 'درخواست ثبت مالکیت:' ) );
				$place_has_owner = ! empty( $active_tk->place_id ) && (int) get_post_meta( (int) $active_tk->place_id, '_kojaqom_owner_id', true ) > 0;
				if ( $is_claim_ticket && ! $place_has_owner && current_user_can( 'kojaqom_manage_owners' ) ) :
					$first_body    = ! empty( $messages ) ? (string) $messages[0]->body : '';
					$parsed_name   = ! empty( $messages ) ? (string) $messages[0]->sender_name : '';
					$parsed_phone  = '';
					if ( preg_match( '/شماره تماس:\s*([^\r\n]+)/u', $first_body, $pm ) ) {
						$parsed_phone = trim( $pm[1] );
					}
					?>
					<div style="margin:14px 0;padding:12px 14px;background:#ecfdf5;border:1px solid #a7f3d0;border-radius:8px;">
						<h3 style="margin:0 0 8px;color:#065f46;">تایید یک‌کلیکی مالکیت و اتصال به پنل کسب‌وکار</h3>
						<p class="description" style="margin:0 0 10px;">پس از احراز هویت متقاضی، با یک کلیک پرونده مالک و حساب پرتال ایجاد شده و این مکان به ایشان متصل می‌شود.</p>
						<form method="post" style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;">
							<?php wp_nonce_field( 'kojaqom_approve_claim_nonce' ); ?>
							<input type="hidden" name="kojaqom_admin_action" value="approve_claim_ticket" />
							<input type="hidden" name="ticket_id" value="<?php echo esc_attr( (string) $active_tk->id ); ?>" />
							<input type="text" name="claim_owner_name" required value="<?php echo esc_attr( $parsed_name ); ?>" placeholder="نام کامل مالک *" />
							<input type="text" name="claim_phone" dir="ltr" required value="<?php echo esc_attr( $parsed_phone ); ?>" placeholder="شماره تماس *" />
							<input type="text" name="claim_brand_name" value="<?php echo esc_attr( get_the_title( (int) $active_tk->place_id ) ); ?>" placeholder="نام برند" />
							<button type="submit" class="button button-primary">تایید مالکیت و اتصال خودکار</button>
						</form>
					</div>
				<?php endif; ?>

				<?php
				$tk_all_body = '';
				foreach ( (array) $messages as $m_scan ) {
					$tk_all_body .= "\n" . (string) $m_scan->body;
				}
				$tk_blog_res  = function_exists( 'kojaqom_resolve_internal_blog_ids_from_text' )
					? kojaqom_resolve_internal_blog_ids_from_text( $tk_all_body )
					: array( 'urls' => array(), 'post_ids' => array() );
				$is_blog_tk   = 'blog_link_request' === (string) $active_tk->category || ! empty( $tk_blog_res['post_ids'] );
				if ( $is_blog_tk ) :
					$owner_places_for_tk = array();
					if ( ! empty( $active_tk->owner_id ) ) {
						$owner_places_for_tk = get_posts(
							array(
								'post_type'      => 'kojaqom_place',
								'post_status'    => array( 'publish', 'pending' ),
								'posts_per_page' => 50,
								'meta_query'     => array( array( 'key' => '_kojaqom_owner_id', 'value' => (int) $active_tk->owner_id ) ),
							)
						);
					}
					?>
					<div style="margin:14px 0;padding:12px 14px;background:#eff6ff;border:1px solid #bfdbfe;border-radius:8px;">
						<h3 style="margin:0 0 6px;color:#1d4ed8;">اتصال یک‌کلیکی مطالب وبلاگ / مجله به صفحه کسب‌وکار</h3>
						<?php if ( ! empty( $tk_blog_res['urls'] ) ) : ?>
							<ul style="margin:6px 0 10px 16px;list-style:disc;">
								<?php foreach ( $tk_blog_res['urls'] as $u_item ) :
									$u_pid = function_exists( 'url_to_postid' ) ? (int) url_to_postid( $u_item ) : 0;
									$u_ok  = $u_pid > 0 && 'publish' === get_post_status( $u_pid ) && in_array( get_post_type( $u_pid ), array( 'post', 'kojaqom_article' ), true );
									?>
									<li>
										<a href="<?php echo esc_url( $u_item ); ?>" target="_blank" rel="noopener noreferrer" dir="ltr"><?php echo esc_html( $u_item ); ?></a>
										<?php if ( $u_ok ) : ?>
											<strong style="color:#0f766e;"> — ✓ شناسایی شد: <?php echo esc_html( get_the_title( $u_pid ) ); ?></strong>
										<?php else : ?>
											<small style="color:#b45309;"> (مطلب منتشرشده داخلی شناسایی نشد)</small>
										<?php endif; ?>
									</li>
								<?php endforeach; ?>
							</ul>
						<?php else : ?>
							<p class="description" style="margin:0 0 8px;">لینک معتبری در متن تیکت یافت نشد؛ می‌توانید لینک مطالب وبلاگ را در کادر زیر وارد کنید.</p>
						<?php endif; ?>
						<form method="post" style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;">
							<?php wp_nonce_field( 'kojaqom_approve_blog_link_nonce' ); ?>
							<input type="hidden" name="kojaqom_admin_action" value="approve_blog_link_ticket" />
							<input type="hidden" name="ticket_id" value="<?php echo esc_attr( (string) $active_tk->id ); ?>" />
							<?php if ( ! empty( $active_tk->place_id ) ) : ?>
								<input type="hidden" name="place_id" value="<?php echo esc_attr( (string) $active_tk->place_id ); ?>" />
								<span>مقصد: <strong><?php echo esc_html( get_the_title( (int) $active_tk->place_id ) ); ?></strong></span>
							<?php elseif ( ! empty( $owner_places_for_tk ) ) : ?>
								<select name="place_id" required>
									<option value="">— انتخاب کسب‌وکار مقصد —</option>
									<?php foreach ( $owner_places_for_tk as $op ) : ?>
										<option value="<?php echo esc_attr( (string) $op->ID ); ?>"><?php echo esc_html( get_the_title( $op ) ); ?></option>
									<?php endforeach; ?>
								</select>
							<?php endif; ?>
							<input type="text" name="extra_blog_urls" dir="ltr" class="regular-text" placeholder="لینک اضافه (اختیاری)" />
							<button type="submit" class="button button-primary">اتصال خودکار لینک‌های وبلاگ به صفحه کسب‌وکار</button>
						</form>
					</div>
				<?php endif; ?>

				<form method="post" style="margin-top:14px;">
					<?php wp_nonce_field( 'kojaqom_reply_ticket_nonce' ); ?>
					<input type="hidden" name="kojaqom_admin_action" value="reply_ticket" />
					<input type="hidden" name="ticket_id" value="<?php echo esc_attr( (string) $active_tk->id ); ?>" />
					<p><textarea name="reply_body" rows="3" class="large-text" placeholder="پاسخ کارشناس پشتیبانی..."></textarea></p>
					<p>
						وضعیت تیکت:
						<select name="ticket_status">
							<option value="open" <?php selected( $active_tk->status, 'open' ); ?>>باز</option>
							<option value="in_progress" <?php selected( $active_tk->status, 'in_progress' ); ?>>در حال بررسی</option>
							<option value="answered" <?php selected( $active_tk->status, 'answered' ); ?>>پاسخ داده‌شده</option>
							<option value="closed" <?php selected( $active_tk->status, 'closed' ); ?>>بسته</option>
						</select>
						<button type="submit" class="button button-primary">ارسال پاسخ و ذخیره وضعیت</button>
					</p>
				</form>
			</div>
		<?php endif; ?>

		<form method="get" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:14px 0;">
			<input type="hidden" name="page" value="kojaqom-crm-tickets" />
			<input type="search" name="s" value="<?php echo esc_attr( $search ); ?>" placeholder="جستجو در موضوع تیکت‌ها..." class="regular-text" />
			<select name="status">
				<option value="">همه وضعیت‌ها</option>
				<option value="open" <?php selected( $status_filter, 'open' ); ?>>باز</option>
				<option value="in_progress" <?php selected( $status_filter, 'in_progress' ); ?>>در حال بررسی</option>
				<option value="answered" <?php selected( $status_filter, 'answered' ); ?>>پاسخ داده‌شده</option>
				<option value="closed" <?php selected( $status_filter, 'closed' ); ?>>بسته</option>
			</select>
			<select name="category">
				<option value="">همه دسته‌بندی‌ها</option>
				<option value="violation_report" <?php selected( $cat_filter, 'violation_report' ); ?>>⚠ گزارش تخلف کسب‌وکار (کاربر عادی)</option>
				<option value="unblock_appeal" <?php selected( $cat_filter, 'unblock_appeal' ); ?>>درخواست رفع مسدودیت</option>
				<option value="user_support" <?php selected( $cat_filter, 'user_support' ); ?>>تیکت پشتیبانی کاربر</option>
				<option value="content_edit" <?php selected( $cat_filter, 'content_edit' ); ?>>ویرایش محتوا / اطلاعات</option>
				<option value="blog_link_request" <?php selected( $cat_filter, 'blog_link_request' ); ?>>اتصال مطالب وبلاگ</option>
				<option value="claim_ownership" <?php selected( $cat_filter, 'claim_ownership' ); ?>>ثبت مالکیت</option>
				<option value="billing" <?php selected( $cat_filter, 'billing' ); ?>>مالی و ارتقای پکیج</option>
				<option value="technical" <?php selected( $cat_filter, 'technical' ); ?>>پشتیبانی فنی</option>
			</select>
			<button type="submit" class="button">فیلتر</button>
			<?php if ( '' !== $search || '' !== $status_filter || '' !== $cat_filter ) : ?>
				<a class="button" href="<?php echo esc_url( admin_url( 'admin.php?page=kojaqom-crm-tickets' ) ); ?>">حذف فیلتر</a>
			<?php endif; ?>
			<span style="margin-right:auto;color:#64748b;">مجموع: <?php echo esc_html( number_format_i18n( $total ) ); ?> تیکت</span>
			<?php if ( current_user_can( 'kojaqom_view_reports' ) ) :
				$tk_csv_url = wp_nonce_url( add_query_arg( array( 'page' => 'kojaqom-crm-reports', 'kojaqom_export_csv' => 'tickets' ), admin_url( 'admin.php' ) ), 'kojaqom_export_csv_tickets' );
				?>
				<a class="button" href="<?php echo esc_url( $tk_csv_url ); ?>">خروجی CSV تیکت‌ها</a>
			<?php endif; ?>
		</form>

		<table class="wp-list-table widefat fixed striped">
			<thead><tr><th style="width:55px;">#</th><th>موضوع</th><th>دسته‌بندی</th><th>اولویت</th><th>وضعیت</th><th>تاریخ (شمسی)</th><th>عملیات</th></tr></thead>
			<tbody>
				<?php if ( empty( $tickets ) ) : ?>
					<tr><td colspan="7">تیکتی با این فیلتر یافت نشد.</td></tr>
				<?php else :
					$tk_blocked_owner_ids = array_map( 'intval', (array) $wpdb->get_col( "SELECT id FROM {$t['owners']} WHERE is_blocked = 1" ) );
					foreach ( $tickets as $tk ) :
						$tk_row_blocked = ! empty( $tk->owner_id ) && in_array( (int) $tk->owner_id, $tk_blocked_owner_ids, true );
						$tk_row_viol    = 'violation_report' === (string) $tk->category;
						?>
					<tr style="<?php echo $tk_row_blocked ? 'background:#fef2f2;' : ( $tk_row_viol ? 'background:#fff7ed;' : '' ); ?>">
						<td>#<?php echo esc_html( (string) $tk->id ); ?></td>
						<td>
							<strong><?php echo esc_html( $tk->subject ); ?></strong>
							<?php if ( $tk_row_viol ) : ?>
								<span style="display:inline-block;margin-right:6px;padding:1px 6px;border-radius:5px;background:#ea580c;color:#fff;font-size:11px;font-weight:700;">⚠ گزارش تخلف کاربر</span>
							<?php endif; ?>
							<?php if ( $tk_row_blocked ) : ?>
								<span style="display:inline-block;margin-right:6px;padding:1px 6px;border-radius:5px;background:#dc2626;color:#fff;font-size:11px;font-weight:700;">🚫 کسب‌وکار مسدود</span>
							<?php endif; ?>
						</td>
						<td><?php echo esc_html( kojaqom_label( 'ticket_category', (string) $tk->category ) ); ?></td>
						<td><?php echo esc_html( kojaqom_label( 'ticket_priority', (string) $tk->priority ) ); ?></td>
						<td><?php echo esc_html( kojaqom_label( 'ticket_status', (string) $tk->status ) ); ?></td>
						<td><?php echo esc_html( kojaqom_jdate( (string) $tk->updated_at, true ) ); ?></td>
						<td><a class="button button-small" href="<?php echo esc_url( admin_url( 'admin.php?page=kojaqom-crm-tickets&ticket_id=' . (int) $tk->id ) ); ?>">مشاهده و پاسخ</a></td>
					</tr>
				<?php endforeach; endif; ?>
			</tbody>
		</table>

		<?php if ( $total_pages > 1 ) : ?>
			<div class="tablenav"><div class="tablenav-pages">
				<?php for ( $i = 1; $i <= $total_pages; $i++ ) :
					$url = add_query_arg( array( 'page' => 'kojaqom-crm-tickets', 's' => $search, 'status' => $status_filter, 'category' => $cat_filter, 'paged' => $i ), admin_url( 'admin.php' ) );
					?>
					<a class="button <?php echo $i === $paged ? 'button-primary' : ''; ?>" href="<?php echo esc_url( $url ); ?>"><?php echo esc_html( kojaqom_fa_digits( (string) $i ) ); ?></a>
				<?php endfor; ?>
			</div></div>
		<?php endif; ?>
	</div>
	<?php
}

/**
 * 5. Tasks & Inbound/Manual Communications (with Mark Read / Mark All Read, Log Call, Delete & Pagination).
 */
function kojaqom_admin_render_tasks(): void {
	if ( ! current_user_can( 'kojaqom_manage_tasks' ) ) {
		wp_die( 'دسترسی غیرمجاز' );
	}
	global $wpdb;
	$t           = kojaqom_get_tables();
	$task_status = isset( $_GET['task_status'] ) ? sanitize_key( wp_unslash( $_GET['task_status'] ) ) : '';
	$task_paged  = max( 1, absint( $_GET['task_paged'] ?? 1 ) );
	$task_pp     = 20;
	$task_offset = ( $task_paged - 1 ) * $task_pp;

	if ( 'open' === $task_status ) {
		$task_total = (int) $wpdb->get_var( "SELECT COUNT(*) FROM {$t['tasks']} WHERE completed = 0" );
		$tasks      = $wpdb->get_results( $wpdb->prepare( "SELECT * FROM {$t['tasks']} WHERE completed = 0 ORDER BY due_date ASC LIMIT %d OFFSET %d", $task_pp, $task_offset ) );
	} elseif ( 'done' === $task_status ) {
		$task_total = (int) $wpdb->get_var( "SELECT COUNT(*) FROM {$t['tasks']} WHERE completed = 1" );
		$tasks      = $wpdb->get_results( $wpdb->prepare( "SELECT * FROM {$t['tasks']} WHERE completed = 1 ORDER BY id DESC LIMIT %d OFFSET %d", $task_pp, $task_offset ) );
	} else {
		$task_total = (int) $wpdb->get_var( "SELECT COUNT(*) FROM {$t['tasks']}" );
		$tasks      = $wpdb->get_results( $wpdb->prepare( "SELECT * FROM {$t['tasks']} ORDER BY completed ASC, due_date ASC LIMIT %d OFFSET %d", $task_pp, $task_offset ) );
	}
	$task_pages  = max( 1, (int) ceil( $task_total / $task_pp ) );

	$comm_paged  = max( 1, absint( $_GET['comm_paged'] ?? 1 ) );
	$comm_pp     = 20;
	$comm_offset = ( $comm_paged - 1 ) * $comm_pp;
	$comm_total  = (int) $wpdb->get_var( "SELECT COUNT(*) FROM {$t['communications']}" );
	$comm_pages  = max( 1, (int) ceil( $comm_total / $comm_pp ) );

	$comms        = $wpdb->get_results( $wpdb->prepare( "SELECT * FROM {$t['communications']} ORDER BY is_read ASC, id DESC LIMIT %d OFFSET %d", $comm_pp, $comm_offset ) );
	$unread       = (int) $wpdb->get_var( "SELECT COUNT(*) FROM {$t['communications']} WHERE is_read = 0" );
	$recent_leads = $wpdb->get_results( "SELECT id, business_name FROM {$t['leads']} ORDER BY id DESC LIMIT 60" );
	$recent_owns  = $wpdb->get_results( "SELECT id, name, brand_name FROM {$t['owners']} ORDER BY id DESC LIMIT 60" );
	?>
	<div class="wrap">
		<h1>وظایف پیگیری CRM و پیام‌های ارتباطی</h1>
		<?php kojaqom_admin_show_notice(); ?>

		<div class="card" style="max-width:960px;margin-bottom:20px;">
			<h2>ثبت وظیفه پیگیری جدید</h2>
			<form method="post">
				<?php wp_nonce_field( 'kojaqom_create_task_nonce' ); ?>
				<input type="hidden" name="kojaqom_admin_action" value="create_task" />
				<p style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;">
					<input type="text" name="title" required class="regular-text" placeholder="عنوان وظیفه (مثال: تماس پیگیری با کافه کتاب)" />
					<select name="target_ref">
						<option value="">مرتبط با پرونده (اختیاری)</option>
						<?php if ( ! empty( $recent_leads ) ) : ?>
							<optgroup label="سرنخ‌های فروش">
								<?php foreach ( $recent_leads as $rl ) : ?>
									<option value="lead:<?php echo esc_attr( (string) $rl->id ); ?>">سرنخ #<?php echo esc_html( (string) $rl->id . ' — ' . $rl->business_name ); ?></option>
								<?php endforeach; ?>
							</optgroup>
						<?php endif; ?>
						<?php if ( ! empty( $recent_owns ) ) : ?>
							<optgroup label="صاحبان کسب‌وکار">
								<?php foreach ( $recent_owns as $ro ) : ?>
									<option value="owner:<?php echo esc_attr( (string) $ro->id ); ?>">مالک #<?php echo esc_html( (string) $ro->id . ' — ' . ( $ro->brand_name ?: $ro->name ) ); ?></option>
								<?php endforeach; ?>
							</optgroup>
						<?php endif; ?>
					</select>
					<input type="text" name="assignee_name" placeholder="مسئول انجام" value="<?php echo esc_attr( wp_get_current_user()->display_name ); ?>" />
					<input type="date" name="due_date" value="<?php echo esc_attr( wp_date( 'Y-m-d' ) ); ?>" />
					<select name="priority"><option value="low">عادی</option><option value="medium" selected>متوسط</option><option value="high">فوری</option></select>
					<select name="status"><option value="new" selected>جدید</option><option value="in_progress">در حال انجام</option><option value="done">انجام‌شده</option></select>
					<button type="submit" class="button button-primary">افزودن وظیفه</button>
				</p>
			</form>
		</div>

		<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px;">
			<h2 style="margin:0;">وظایف تیم CRM (<?php echo esc_html( number_format_i18n( $task_total ) ); ?> مورد)</h2>
			<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
				<form id="kq-bulk-tasks-form" method="post" style="display:flex;gap:6px;align-items:center;">
					<?php wp_nonce_field( 'kojaqom_bulk_tasks_nonce' ); ?>
					<input type="hidden" name="kojaqom_admin_action" value="bulk_tasks" />
					<select name="bulk_op">
						<option value="">اقدام گروهی وظایف...</option>
						<option value="mark_done">علامت‌گذاری انجام‌شده</option>
						<option value="mark_open">بازگشایی گروهی</option>
						<option value="delete_selected">حذف گروهی</option>
					</select>
					<button type="submit" class="button">اعمال</button>
				</form>
				<form method="get" style="display:flex;gap:6px;align-items:center;">
					<input type="hidden" name="page" value="kojaqom-crm-tasks" />
					<input type="hidden" name="comm_paged" value="<?php echo esc_attr( (string) $comm_paged ); ?>" />
					<select name="task_status">
						<option value="" <?php selected( $task_status, '' ); ?>>همه وظایف</option>
						<option value="open" <?php selected( $task_status, 'open' ); ?>>در حال انجام</option>
						<option value="done" <?php selected( $task_status, 'done' ); ?>>تکمیل‌شده</option>
					</select>
					<button type="submit" class="button">فیلتر</button>
				</form>
			</div>
		</div>
		<table class="wp-list-table widefat fixed striped" style="margin-bottom:14px;">
			<thead><tr><th style="width:48px;">انتخاب</th><th>عنوان و پرونده مرتبط</th><th>مسئول</th><th style="width:110px;">سررسید (شمسی)</th><th style="width:85px;">اولویت</th><th style="width:95px;">وضعیت</th><th style="width:190px;">عملیات</th></tr></thead>
			<tbody>
				<?php if ( empty( $tasks ) ) : ?>
					<tr><td colspan="7">وظیفه‌ای ثبت نشده است.</td></tr>
				<?php else : foreach ( (array) $tasks as $tk ) : ?>
					<tr>
						<td><input type="checkbox" form="kq-bulk-tasks-form" name="task_ids[]" value="<?php echo esc_attr( (string) $tk->id ); ?>" /></td>
						<td>
							<strong><?php echo esc_html( $tk->title ); ?></strong>
							<?php if ( ! empty( $tk->target_name ) ) : ?>
								<div><small style="color:#0f766e;"><?php echo esc_html( (string) $tk->target_name ); ?></small></div>
							<?php endif; ?>
						</td>
						<td><?php echo esc_html( $tk->assignee_name ); ?></td>
						<td><?php echo esc_html( kojaqom_jdate( (string) $tk->due_date ) ); ?></td>
						<td><?php echo esc_html( kojaqom_label( 'task_priority', (string) $tk->priority ) ); ?></td>
						<td><?php echo esc_html( kojaqom_label( 'task_status', (string) ( $tk->status ?: ( $tk->completed ? 'done' : 'new' ) ) ) ); ?></td>
						<td style="display:flex;gap:6px;align-items:center;">
							<form method="post" style="display:inline;">
								<?php wp_nonce_field( 'kojaqom_toggle_task_nonce' ); ?>
								<input type="hidden" name="kojaqom_admin_action" value="toggle_task" />
								<input type="hidden" name="task_id" value="<?php echo esc_attr( (string) $tk->id ); ?>" />
								<input type="hidden" name="done" value="<?php echo $tk->completed ? '0' : '1'; ?>" />
								<button type="submit" class="button button-small"><?php echo $tk->completed ? '✓ انجام‌شده (بازگشایی)' : 'علامت انجام شد'; ?></button>
							</form>
							<form method="post" style="display:inline;" onsubmit="return confirm('وظیفه حذف شود؟');">
								<?php wp_nonce_field( 'kojaqom_delete_task_nonce' ); ?>
								<input type="hidden" name="kojaqom_admin_action" value="delete_task" />
								<input type="hidden" name="task_id" value="<?php echo esc_attr( (string) $tk->id ); ?>" />
								<button type="submit" class="button button-small button-link-delete">حذف</button>
							</form>
						</td>
					</tr>
				<?php endforeach; endif; ?>
			</tbody>
		</table>
		<?php if ( $task_pages > 1 ) : ?>
			<div class="tablenav" style="margin-bottom:20px;"><div class="tablenav-pages">
				<?php for ( $i = 1; $i <= $task_pages; $i++ ) :
					$url = add_query_arg( array( 'page' => 'kojaqom-crm-tasks', 'task_status' => $task_status, 'task_paged' => $i, 'comm_paged' => $comm_paged ), admin_url( 'admin.php' ) );
					?>
					<a class="button <?php echo $i === $task_paged ? 'button-primary' : ''; ?>" href="<?php echo esc_url( $url ); ?>"><?php echo esc_html( kojaqom_fa_digits( (string) $i ) ); ?></a>
				<?php endfor; ?>
			</div></div>
		<?php endif; ?>

		<div class="card" style="max-width:860px;margin-bottom:20px;">
			<h2>ثبت تماس یا پیگیری دستی CRM</h2>
			<form method="post">
				<?php wp_nonce_field( 'kojaqom_create_comm_nonce' ); ?>
				<input type="hidden" name="kojaqom_admin_action" value="create_comm_log" />
				<p style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;">
					<select name="comm_type">
						<option value="call">تماس تلفنی</option>
						<option value="whatsapp">واتساپ</option>
						<option value="sms">پیامک</option>
						<option value="email">ایمیل</option>
					</select>
					<select name="direction">
						<option value="outbound">خروجی (پیگیری ما)</option>
						<option value="inbound">ورودی (تماس مشتری)</option>
					</select>
					<select name="target_type">
						<option value="manual">عمومی</option>
						<option value="owner">مالک کسب‌وکار</option>
						<option value="lead">سرنخ فروش</option>
					</select>
					<input type="number" name="target_id" min="0" style="width:110px;" placeholder="شناسه پرونده" />
					<input type="text" name="target_name" required placeholder="نام مخاطب / کسب‌وکار *" />
					<input type="text" name="contact_info" dir="ltr" placeholder="شماره تماس / ایمیل" />
					<input type="text" name="subject" placeholder="موضوع پیگیری" />
				</p>
				<p><textarea name="summary" rows="2" class="large-text" required placeholder="خلاصه مکالمه و نتیجه پیگیری..."></textarea></p>
				<button type="submit" class="button button-primary">ثبت گزارش تماس</button>
			</form>
		</div>

		<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px;">
			<h2 style="margin:0;">صندوق پیام‌های تماس با ما و تاریخچه ارتباطات (<?php echo esc_html( number_format_i18n( $unread ) ); ?> خوانده‌نشده)</h2>
			<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
				<?php if ( current_user_can( 'kojaqom_view_reports' ) ) :
					$cm_csv_url = wp_nonce_url( add_query_arg( array( 'page' => 'kojaqom-crm-reports', 'kojaqom_export_csv' => 'communications' ), admin_url( 'admin.php' ) ), 'kojaqom_export_csv_communications' );
					?>
					<a class="button" href="<?php echo esc_url( $cm_csv_url ); ?>">خروجی CSV مکاتبات</a>
				<?php endif; ?>
				<?php if ( $unread > 0 ) : ?>
					<form method="post">
						<?php wp_nonce_field( 'kojaqom_mark_all_comms_nonce' ); ?>
						<input type="hidden" name="kojaqom_admin_action" value="mark_all_comms_read" />
						<button type="submit" class="button">علامت‌گذاری همه به عنوان خوانده‌شده</button>
					</form>
				<?php endif; ?>
			</div>
		</div>
		<table class="wp-list-table widefat fixed striped">
			<thead><tr><th style="width:105px;">نوع</th><th>فرستنده / مخاطب</th><th>اطلاعات تماس</th><th>موضوع</th><th>پیام / خلاصه</th><th>کارشناس</th><th>تاریخ (شمسی)</th><th style="width:150px;">عملیات</th></tr></thead>
			<tbody>
				<?php if ( empty( $comms ) ) : ?>
					<tr><td colspan="8">پیامی ثبت نشده است.</td></tr>
				<?php else : foreach ( $comms as $cm ) :
					$is_unread = empty( $cm->is_read );
					?>
					<tr style="<?php echo $is_unread ? 'background:#f0fdfa;font-weight:600;' : ''; ?>">
						<td><?php echo esc_html( kojaqom_label( 'comm_type', (string) $cm->comm_type ) ); ?></td>
						<td><strong><?php echo esc_html( $cm->target_name ); ?></strong><?php echo ! empty( $cm->target_id ) ? ' <small>(#' . esc_html( (string) $cm->target_id ) . ')</small>' : ''; ?></td>
						<td dir="ltr"><?php echo esc_html( $cm->contact_info ); ?></td>
						<td><?php echo esc_html( $cm->subject ); ?></td>
						<td><?php echo esc_html( $cm->summary ); ?></td>
						<td><?php echo esc_html( $cm->agent_name ?: '—' ); ?></td>
						<td><?php echo esc_html( kojaqom_jdate( (string) $cm->created_at, true ) ); ?></td>
						<td style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">
							<?php if ( $is_unread ) : ?>
								<form method="post" style="display:inline;">
									<?php wp_nonce_field( 'kojaqom_mark_comm_nonce' ); ?>
									<input type="hidden" name="kojaqom_admin_action" value="mark_comm_read" />
									<input type="hidden" name="comm_id" value="<?php echo esc_attr( (string) $cm->id ); ?>" />
									<button type="submit" class="button button-small button-primary">خوانده شد</button>
								</form>
							<?php else : ?>
								<span style="color:#64748b;">✓ خوانده‌شده</span>
							<?php endif; ?>
							<form method="post" style="display:inline;" onsubmit="return confirm('این پیام ارتباطی حذف شود؟');">
								<?php wp_nonce_field( 'kojaqom_delete_comm_nonce' ); ?>
								<input type="hidden" name="kojaqom_admin_action" value="delete_comm" />
								<input type="hidden" name="comm_id" value="<?php echo esc_attr( (string) $cm->id ); ?>" />
								<button type="submit" class="button button-small button-link-delete">حذف</button>
							</form>
						</td>
					</tr>
				<?php endforeach; endif; ?>
			</tbody>
		</table>

		<?php if ( $comm_pages > 1 ) : ?>
			<div class="tablenav"><div class="tablenav-pages">
				<?php for ( $i = 1; $i <= $comm_pages; $i++ ) :
					$url = add_query_arg( array( 'page' => 'kojaqom-crm-tasks', 'task_status' => $task_status, 'task_paged' => $task_paged, 'comm_paged' => $i ), admin_url( 'admin.php' ) );
					?>
					<a class="button <?php echo $i === $comm_paged ? 'button-primary' : ''; ?>" href="<?php echo esc_url( $url ); ?>"><?php echo esc_html( kojaqom_fa_digits( (string) $i ) ); ?></a>
				<?php endfor; ?>
			</div></div>
		<?php endif; ?>
	</div>
	<?php
}

/**
 * 6. VIP Campaigns & Ad Slots Management (Full lifecycle: Pause / Resume / End / Delete + Impressions/Clicks).
 */
function kojaqom_admin_render_campaigns(): void {
	if ( ! current_user_can( 'kojaqom_manage_campaigns' ) ) {
		wp_die( 'دسترسی غیرمجاز' );
	}
	global $wpdb;
	$t             = kojaqom_get_tables();
	$search        = isset( $_GET['s'] ) ? sanitize_text_field( wp_unslash( $_GET['s'] ) ) : '';
	$status_filter = isset( $_GET['status'] ) ? sanitize_key( wp_unslash( $_GET['status'] ) ) : '';
	$paged         = max( 1, absint( $_GET['paged'] ?? 1 ) );
	$per_page      = 20;
	$offset        = ( $paged - 1 ) * $per_page;

	$where_parts = array( '1=1' );
	$params      = array();
	if ( '' !== $search ) {
		$where_parts[] = 'title LIKE %s';
		$params[]      = '%' . $wpdb->esc_like( $search ) . '%';
	}
	if ( in_array( $status_filter, array( 'active', 'paused', 'ended' ), true ) ) {
		$where_parts[] = 'status = %s';
		$params[]      = $status_filter;
	}
	$where_sql   = implode( ' AND ', $where_parts );
	$count_sql   = "SELECT COUNT(*) FROM {$t['campaigns']} WHERE {$where_sql}";
	$total       = empty( $params ) ? (int) $wpdb->get_var( $count_sql ) : (int) $wpdb->get_var( $wpdb->prepare( $count_sql, ...$params ) );
	$query_sql   = "SELECT * FROM {$t['campaigns']} WHERE {$where_sql} ORDER BY id DESC LIMIT %d OFFSET %d";
	$campaigns   = $wpdb->get_results( $wpdb->prepare( $query_sql, ...array_merge( $params, array( $per_page, $offset ) ) ) );
	$total_pages = max( 1, (int) ceil( $total / $per_page ) );

	$owners = $wpdb->get_results( "SELECT id, name, brand_name FROM {$t['owners']} ORDER BY id DESC LIMIT 500" );
	$places = get_posts( array( 'post_type' => 'kojaqom_place', 'post_status' => 'publish', 'posts_per_page' => 500 ) );
	?>
	<div class="wrap">
		<h1>کمپین‌های تبلیغاتی و جایگاه‌های ویژه VIP</h1>
		<?php kojaqom_admin_show_notice(); ?>

		<div class="card" style="max-width:820px;margin-bottom:20px;">
			<h2>ایجاد کمپین و فعال‌سازی خودکار جایگاه VIP</h2>
			<form method="post">
				<?php wp_nonce_field( 'kojaqom_create_campaign_nonce' ); ?>
				<input type="hidden" name="kojaqom_admin_action" value="create_campaign" />
				<table class="form-table">
					<tr><th>عنوان کمپین *</th><td><input type="text" name="title" required class="regular-text" placeholder="پکیج نوروزی پین VIP نقشه" /></td></tr>
					<tr><th>مکان هدف *</th><td>
						<select name="place_id" required>
							<?php foreach ( $places as $pl ) : ?>
								<option value="<?php echo esc_attr( (string) $pl->ID ); ?>"><?php echo esc_html( get_the_title( $pl ) ); ?></option>
							<?php endforeach; ?>
						</select>
					</td></tr>
					<tr><th>صاحب کسب‌وکار</th><td>
						<select name="owner_id">
							<option value="0">— انتخاب کنید —</option>
							<?php foreach ( (array) $owners as $o ) : ?>
								<option value="<?php echo esc_attr( (string) $o->id ); ?>"><?php echo esc_html( $o->brand_name ?: $o->name ); ?></option>
							<?php endforeach; ?>
						</select>
					</td></tr>
					<tr><th>نوع جایگاه و مدت (روز)</th><td>
						<select name="slot_type">
							<option value="map_pin_vip">پین طلایی نقشه (VIP حضوری)</option>
							<option value="homepage_featured">برگزیده صفحه نخست</option>
							<option value="category_top">صدر دسته‌بندی</option>
							<option value="online_featured">برگزیده کسب‌وکارهای آنلاین</option>
							<option value="online_vip">جایگاه ویژه آنلاین (VIP)</option>
						</select>
						&nbsp;مدت: <input type="number" name="duration_days" value="30" min="1" max="365" style="width:75px;" /> روز
						&nbsp;مبلغ (تومان): <input type="number" name="budget_toman" value="2400000" min="0" style="width:120px;" />
					</td></tr>
				</table>
				<?php submit_button( 'ایجاد و فعال‌سازی کمپین VIP' ); ?>
			</form>
		</div>

		<form method="get" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:14px 0;">
			<input type="hidden" name="page" value="kojaqom-crm-campaigns" />
			<input type="search" name="s" value="<?php echo esc_attr( $search ); ?>" placeholder="جستجوی عنوان کمپین..." class="regular-text" />
			<select name="status">
				<option value="">همه وضعیت‌ها</option>
				<option value="active" <?php selected( $status_filter, 'active' ); ?>>فعال</option>
				<option value="paused" <?php selected( $status_filter, 'paused' ); ?>>متوقف</option>
				<option value="ended" <?php selected( $status_filter, 'ended' ); ?>>خاتمه‌یافته</option>
			</select>
			<button type="submit" class="button">فیلتر</button>
			<span style="margin-right:auto;color:#64748b;">مجموع: <?php echo esc_html( number_format_i18n( $total ) ); ?> کمپین</span>
		</form>

		<table class="wp-list-table widefat fixed striped">
			<thead><tr><th style="width:50px;">#</th><th>عنوان کمپین</th><th>مکان</th><th>جایگاه</th><th>بودجه</th><th>نمایش / کلیک</th><th>انقضا (شمسی)</th><th>وضعیت</th><th style="width:210px;">عملیات</th></tr></thead>
			<tbody>
				<?php if ( empty( $campaigns ) ) : ?>
					<tr><td colspan="9">کمپینی یافت نشد.</td></tr>
				<?php else : foreach ( (array) $campaigns as $cp ) : ?>
					<tr>
						<td>#<?php echo esc_html( (string) $cp->id ); ?></td>
						<td><strong><?php echo esc_html( $cp->title ); ?></strong></td>
						<td><?php echo esc_html( get_the_title( (int) $cp->place_id ) ); ?></td>
						<td><?php echo esc_html( kojaqom_label( 'campaign_slot', (string) $cp->slot_type ) ); ?></td>
						<td><?php echo esc_html( number_format_i18n( (int) $cp->budget_toman ) ); ?></td>
						<td><?php echo esc_html( number_format_i18n( (int) $cp->impressions ) . ' / ' . number_format_i18n( (int) $cp->clicks ) ); ?></td>
						<td><?php echo esc_html( kojaqom_jdate( (string) $cp->end_date ) ); ?></td>
						<td><?php echo esc_html( kojaqom_label( 'campaign_status', (string) $cp->status ) ); ?></td>
						<td style="display:flex;flex-wrap:wrap;gap:4px;">
							<?php if ( 'active' === $cp->status ) : ?>
								<form method="post" style="display:inline;">
									<?php wp_nonce_field( 'kojaqom_campaign_status_nonce' ); ?>
									<input type="hidden" name="kojaqom_admin_action" value="update_campaign_status" />
									<input type="hidden" name="campaign_id" value="<?php echo esc_attr( (string) $cp->id ); ?>" />
									<input type="hidden" name="new_status" value="paused" />
									<button type="submit" class="button button-small">توقف موقت</button>
								</form>
								<form method="post" style="display:inline;">
									<?php wp_nonce_field( 'kojaqom_campaign_status_nonce' ); ?>
									<input type="hidden" name="kojaqom_admin_action" value="update_campaign_status" />
									<input type="hidden" name="campaign_id" value="<?php echo esc_attr( (string) $cp->id ); ?>" />
									<input type="hidden" name="new_status" value="ended" />
									<button type="submit" class="button button-small">خاتمه</button>
								</form>
							<?php else : ?>
								<form method="post" style="display:inline;">
									<?php wp_nonce_field( 'kojaqom_campaign_status_nonce' ); ?>
									<input type="hidden" name="kojaqom_admin_action" value="update_campaign_status" />
									<input type="hidden" name="campaign_id" value="<?php echo esc_attr( (string) $cp->id ); ?>" />
									<input type="hidden" name="new_status" value="active" />
									<button type="submit" class="button button-small button-primary">فعال‌سازی</button>
								</form>
							<?php endif; ?>
							<form method="post" style="display:inline;" onsubmit="return confirm('کمپین حذف شود؟');">
								<?php wp_nonce_field( 'kojaqom_delete_campaign_nonce' ); ?>
								<input type="hidden" name="kojaqom_admin_action" value="delete_campaign" />
								<input type="hidden" name="campaign_id" value="<?php echo esc_attr( (string) $cp->id ); ?>" />
								<button type="submit" class="button button-small button-link-delete">حذف</button>
							</form>
						</td>
					</tr>
				<?php endforeach; endif; ?>
			</tbody>
		</table>

		<?php if ( $total_pages > 1 ) : ?>
			<div class="tablenav"><div class="tablenav-pages">
				<?php for ( $i = 1; $i <= $total_pages; $i++ ) :
					$url = add_query_arg( array( 'page' => 'kojaqom-crm-campaigns', 's' => $search, 'status' => $status_filter, 'paged' => $i ), admin_url( 'admin.php' ) );
					?>
					<a class="button <?php echo $i === $paged ? 'button-primary' : ''; ?>" href="<?php echo esc_url( $url ); ?>"><?php echo esc_html( kojaqom_fa_digits( (string) $i ) ); ?></a>
				<?php endfor; ?>
			</div></div>
		<?php endif; ?>

		<?php
		$offers_list = (array) $wpdb->get_results( "SELECT * FROM {$t['offers']} ORDER BY id DESC LIMIT 100" );
		?>
		<hr style="margin:28px 0;" />
		<h2 id="kq-admin-offers">مدیریت تخفیف‌ها و کوپن‌های زمان‌دار (حضوری و آنلاین)</h2>
		<p class="description">تخفیف‌های ثبت‌شده توسط صاحبان کسب‌وکار از پنل یا ثبت مستقیم مدیر در اینجا قابل تایید، توقف و حذف هستند و در صفحه «پیشنهاد ویژه» و کارت/صفحه کسب‌وکار نمایش داده می‌شوند.</p>

		<div class="card" style="max-width:860px;margin-bottom:20px;">
			<h3>ایجاد تخفیف یا کد تخفیف زمان‌دار جدید</h3>
			<form method="post">
				<?php wp_nonce_field( 'kojaqom_create_offer_nonce' ); ?>
				<input type="hidden" name="kojaqom_admin_action" value="create_offer" />
				<table class="form-table">
					<tr><th>مکان / کسب‌وکار *</th><td>
						<select name="offer_place_id" required>
							<?php foreach ( $places as $pl ) :
								$is_on = function_exists( 'kojaqom_is_online_place' ) && kojaqom_is_online_place( (int) $pl->ID );
								?>
								<option value="<?php echo esc_attr( (string) $pl->ID ); ?>"><?php echo esc_html( get_the_title( $pl ) . ( $is_on ? ' (آنلاین)' : '' ) ); ?></option>
							<?php endforeach; ?>
						</select>
					</td></tr>
					<tr><th>عنوان پیشنهاد *</th><td><input type="text" name="offer_title" required class="regular-text" placeholder="مثال: ۲۰ درصد تخفیف منوی عصرانه" /></td></tr>
					<tr><th>برچسب تخفیف و کد کوپن</th><td>
						برچسب کوتاه *: <input type="text" name="offer_discount_label" required style="width:150px;" placeholder="۲۰٪ تخفیف" />
						&nbsp;کد تخفیف (اختیاری): <input type="text" name="offer_coupon_code" dir="ltr" style="width:150px;" placeholder="QOM20" />
					</td></tr>
					<tr><th>نحوه استفاده و تاریخ انقضا *</th><td>
						<select name="offer_scope">
							<option value="both">حضوری و آنلاین</option>
							<option value="in_person">ویژه خرید حضوری</option>
							<option value="online">ویژه سفارش آنلاین</option>
						</select>
						&nbsp;تاریخ انقضا (میلادی): <input type="date" name="offer_expires_at" required value="<?php echo esc_attr( wp_date( 'Y-m-d', time() + 14 * DAY_IN_SECONDS ) ); ?>" />
					</td></tr>
					<tr><th>شرایط استفاده (اختیاری)</th><td><textarea name="offer_description" rows="2" class="large-text" placeholder="مثال: قابل استفاده برای سفارش‌های بالای ۳۰۰ هزار تومان تا پایان ماه"></textarea></td></tr>
				</table>
				<?php submit_button( 'ثبت و انتشار تخفیف زمان‌دار' ); ?>
			</form>
		</div>

		<table class="wp-list-table widefat fixed striped">
			<thead><tr><th style="width:50px;">#</th><th>عنوان و کسب‌وکار</th><th style="width:110px;">تخفیف</th><th style="width:110px;">کد کوپن</th><th style="width:115px;">حوزه</th><th style="width:110px;">انقضا (شمسی)</th><th style="width:75px;">کپی کد</th><th style="width:95px;">وضعیت</th><th style="width:200px;">عملیات</th></tr></thead>
			<tbody>
				<?php if ( empty( $offers_list ) ) : ?>
					<tr><td colspan="9">هنوز تخفیف یا کوپن زمان‌داری ثبت نشده است.</td></tr>
				<?php else : foreach ( $offers_list as $of ) : ?>
					<tr>
						<td>#<?php echo esc_html( (string) $of->id ); ?></td>
						<td>
							<strong><?php echo esc_html( (string) $of->title ); ?></strong>
							<div><small><?php echo esc_html( get_the_title( (int) $of->place_id ) ); ?></small></div>
						</td>
						<td><span style="display:inline-block;padding:2px 8px;border-radius:6px;background:#ffe4e6;color:#be123c;font-weight:700;"><?php echo esc_html( (string) $of->discount_label ); ?></span></td>
						<td dir="ltr"><code><?php echo esc_html( $of->coupon_code ?: '—' ); ?></code></td>
						<td><?php echo esc_html( kojaqom_label( 'offer_scope', (string) $of->offer_scope ) ); ?></td>
						<td><?php echo esc_html( kojaqom_jdate( (string) $of->expires_at ) ); ?></td>
						<td><?php echo esc_html( number_format_i18n( (int) $of->usage_clicks ) ); ?></td>
						<td><?php echo esc_html( kojaqom_label( 'offer_status', (string) $of->status ) ); ?></td>
						<td style="display:flex;flex-wrap:wrap;gap:4px;">
							<?php if ( 'active' !== (string) $of->status ) : ?>
								<form method="post" style="display:inline;">
									<?php wp_nonce_field( 'kojaqom_offer_status_nonce' ); ?>
									<input type="hidden" name="kojaqom_admin_action" value="update_offer_status" />
									<input type="hidden" name="offer_id" value="<?php echo esc_attr( (string) $of->id ); ?>" />
									<input type="hidden" name="new_status" value="active" />
									<button type="submit" class="button button-small button-primary">تایید / فعال</button>
								</form>
							<?php else : ?>
								<form method="post" style="display:inline;">
									<?php wp_nonce_field( 'kojaqom_offer_status_nonce' ); ?>
									<input type="hidden" name="kojaqom_admin_action" value="update_offer_status" />
									<input type="hidden" name="offer_id" value="<?php echo esc_attr( (string) $of->id ); ?>" />
									<input type="hidden" name="new_status" value="paused" />
									<button type="submit" class="button button-small">توقف</button>
								</form>
							<?php endif; ?>
							<form method="post" style="display:inline;" onsubmit="return confirm('این تخفیف حذف شود؟');">
								<?php wp_nonce_field( 'kojaqom_delete_offer_nonce' ); ?>
								<input type="hidden" name="kojaqom_admin_action" value="delete_offer" />
								<input type="hidden" name="offer_id" value="<?php echo esc_attr( (string) $of->id ); ?>" />
								<button type="submit" class="button button-small button-link-delete">حذف</button>
							</form>
						</td>
					</tr>
				<?php endforeach; endif; ?>
			</tbody>
		</table>
	</div>
	<?php
}

/**
 * 7. Homepage 10-Section Layout Editor, Site & Payment Settings, and Demo Seeder.
 */
function kojaqom_admin_render_settings(): void {
	if ( ! current_user_can( 'kojaqom_manage_settings' ) ) {
		wp_die( 'دسترسی غیرمجاز' );
	}
	$s                 = kojaqom_get_site_settings();
	$sections          = kojaqom_get_homepage_sections();
	$del_uninstall     = (bool) get_option( 'kojaqom_delete_data_on_uninstall', false );
	$const_zp_merchant = defined( 'KOJAQOM_ZARINPAL_MERCHANT_ID' ) && '' !== (string) KOJAQOM_ZARINPAL_MERCHANT_ID;
	$has_zp_merchant   = ! empty( $s['zarinpal_merchant_id'] );
	$const_zb_merchant = defined( 'KOJAQOM_ZIBAL_MERCHANT' ) && '' !== (string) KOJAQOM_ZIBAL_MERCHANT;
	$has_zb_merchant   = ! empty( $s['zibal_merchant'] );
	$const_kv_key      = defined( 'KOJAQOM_KAVENEGAR_API_KEY' ) && '' !== (string) KOJAQOM_KAVENEGAR_API_KEY;
	$has_kv_key        = ! empty( $s['kavenegar_api_key'] );
	$const_mp_user     = defined( 'KOJAQOM_MELIPAYAMAK_USERNAME' ) && '' !== (string) KOJAQOM_MELIPAYAMAK_USERNAME;
	$const_mp_pass     = defined( 'KOJAQOM_MELIPAYAMAK_PASSWORD' ) && '' !== (string) KOJAQOM_MELIPAYAMAK_PASSWORD;
	$has_mp_pass       = ! empty( $s['melipayamak_password'] );
	$const_wh_secret   = defined( 'KOJAQOM_WEBHOOK_SECRET' ) && '' !== (string) KOJAQOM_WEBHOOK_SECRET;
	$has_wh_secret     = ! empty( $s['crm_webhook_secret'] );
	$const_ts_site     = defined( 'KOJAQOM_TURNSTILE_SITE_KEY' ) && '' !== (string) KOJAQOM_TURNSTILE_SITE_KEY;
	$const_ts_secret   = defined( 'KOJAQOM_TURNSTILE_SECRET_KEY' ) && '' !== (string) KOJAQOM_TURNSTILE_SECRET_KEY;
	$has_ts_secret     = ! empty( $s['turnstile_secret_key'] );
	?>
	<div class="wrap">
		<h1>چیدمان صفحه نخست، درگاه‌های پرداخت، سامانه پیامکی و تنظیمات</h1>
		<?php kojaqom_admin_show_notice(); ?>
		<?php if ( ! function_exists( 'openssl_encrypt' ) ) : ?>
			<div class="notice notice-warning"><p><strong>هشدار امنیتی هاست:</strong> افزونه PHP <code>openssl</code> روی این سرور فعال نیست؛ در نتیجه کلیدهای درگاه پرداخت، پیامک و وب‌هوک نمی‌توانند به‌صورت رمزنگاری‌شده (AES-256-GCM) ذخیره شوند. توصیه می‌شود افزونه OpenSSL را در cPanel فعال کنید یا کلیدهای حساس را در فایل <code>wp-config.php</code> تعریف نمایید.</p></div>
		<?php endif; ?>

		<div class="card" style="max-width:860px;margin-bottom:20px;">
			<h2>نصب تک‌کلیکی داده‌های نمونه شهر قم</h2>
			<p>با کلیک بر روی دکمه زیر، ۶ دسته‌بندی اصلی، ۸ محله شاخص قم، ۵ صاحب کسب‌وکار، ۸ مکان معروف، ۲ رویداد، ۲ راهنمای شهری و رکوردهای اولیه CRM به صورت امن و بدون تکرار ایجاد می‌شوند.</p>
			<form method="post">
				<?php wp_nonce_field( 'kojaqom_seed_demo_nonce' ); ?>
				<input type="hidden" name="kojaqom_admin_action" value="seed_demo" />
				<button type="submit" class="button button-primary button-hero">نصب کامل داده‌های نمونه شهر قم</button>
			</form>
		</div>

		<div class="card" style="max-width:960px;margin-bottom:20px;">
			<h2>ویرایش جزئیات و متن‌های تمام صفحات نمایشی سایت</h2>
			<p>برای ویرایش تک‌تک تیترها، زیرتیترها، دکمه‌ها، منوها، پاورقی، رنگ‌بندی، تصویر هیرو، تعرفه‌های تبلیغات، سوالات متداول، قوانین و صفحه ۴۰۴ وارد ویرایشگر ۱۴بخشی صفحات نمایشی شوید.</p>
			<p>
				<a class="button button-primary" href="<?php echo esc_url( admin_url( 'admin.php?page=kojaqom-crm-pages-editor' ) ); ?>">ورود به ویرایشگر کل صفحات نمایشی ←</a>
				<?php if ( function_exists( 'kojaqom_is_main_admin' ) && kojaqom_is_main_admin() ) : ?>
					&nbsp;<a class="button" href="<?php echo esc_url( admin_url( 'admin.php?page=kojaqom-crm-permissions' ) ); ?>">مدیریت سطوح دسترسی نقش‌ها و افراد ←</a>
					&nbsp;<a class="button" href="<?php echo esc_url( admin_url( 'admin.php?page=kojaqom-crm-permissions&tab=logs' ) ); ?>">گزارش پیامک‌ها و ممیزی امنیتی ←</a>
				<?php endif; ?>
			</p>
		</div>

		<div class="card" style="max-width:960px;margin-bottom:20px;">
			<h2>چیدمان ۱۰ بخش صفحه نخست (Homepage Builder)</h2>
			<p class="description">نکته: تیتر اصلی، زیرعنوان و تصویر پس‌زمینه بخش <code>hero</code> و <code>banner</code> در تب «صفحه نخست (هیرو و بنر)» داخل <a href="<?php echo esc_url( admin_url( 'admin.php?page=kojaqom-crm-pages-editor&tab=home' ) ); ?>">ویرایشگر صفحات نمایشی</a> مدیریت می‌شود؛ اینجا ترتیب و فعال/غیرفعال بودن بخش‌ها را کنترل کنید.</p>
			<form method="post">
				<?php wp_nonce_field( 'kojaqom_save_layout_nonce' ); ?>
				<input type="hidden" name="kojaqom_admin_action" value="save_homepage_layout" />
				<table class="widefat striped">
					<thead><tr><th>فعال</th><th>ترتیب</th><th>کلید بخش</th><th>عنوان نمایشی</th><th>زیرعنوان</th><th>تعداد آیتم</th></tr></thead>
					<tbody>
						<?php foreach ( $sections as $sec ) : $k = (string) $sec['key']; ?>
							<tr>
								<td><input type="checkbox" name="sec_enabled[<?php echo esc_attr( $k ); ?>]" value="1" <?php checked( ! empty( $sec['enabled'] ) ); ?> /></td>
								<td><input type="number" name="sec_order[<?php echo esc_attr( $k ); ?>]" value="<?php echo esc_attr( (string) $sec['order'] ); ?>" style="width:60px;" min="1" max="20" /></td>
								<td><code><?php echo esc_html( $k ); ?></code></td>
								<?php if ( 'hero' === $k || 'banner' === $k ) : ?>
									<td colspan="2">
										<input type="hidden" name="sec_title[<?php echo esc_attr( $k ); ?>]" value="<?php echo esc_attr( (string) $sec['title'] ); ?>" />
										<input type="hidden" name="sec_subtitle[<?php echo esc_attr( $k ); ?>]" value="<?php echo esc_attr( (string) $sec['subtitle'] ); ?>" />
										<span class="description">متن، تصویر و دکمه‌های این بخش از <a href="<?php echo esc_url( admin_url( 'admin.php?page=kojaqom-crm-pages-editor&tab=home' ) ); ?>">ویرایشگر هیرو و بنر</a> تنظیم می‌شود.</span>
									</td>
								<?php else : ?>
									<td><input type="text" name="sec_title[<?php echo esc_attr( $k ); ?>]" value="<?php echo esc_attr( (string) $sec['title'] ); ?>" class="regular-text" /></td>
									<td><input type="text" name="sec_subtitle[<?php echo esc_attr( $k ); ?>]" value="<?php echo esc_attr( (string) $sec['subtitle'] ); ?>" class="regular-text" /></td>
								<?php endif; ?>
								<td><input type="number" name="sec_limit[<?php echo esc_attr( $k ); ?>]" value="<?php echo esc_attr( (string) $sec['limit'] ); ?>" style="width:60px;" min="1" max="24" /></td>
							</tr>
						<?php endforeach; ?>
					</tbody>
				</table>
				<?php submit_button( 'ذخیره چیدمان صفحه نخست' ); ?>
			</form>
		</div>

		<form method="post" style="max-width:960px;">
			<?php wp_nonce_field( 'kojaqom_save_settings_nonce' ); ?>
			<input type="hidden" name="kojaqom_admin_action" value="save_settings" />

			<div class="card" style="max-width:960px;margin-bottom:20px;">
				<h2>تنظیمات عمومی، امنیت و شبکه‌های اجتماعی</h2>
				<table class="form-table" role="presentation">
					<tr><th><label for="kq_st_title">عنوان سایت</label></th><td><input id="kq_st_title" name="site_title" type="text" class="regular-text" value="<?php echo esc_attr( (string) $s['site_title'] ); ?>" /></td></tr>
					<tr><th><label for="kq_st_tag">شعار سایت</label></th><td><input id="kq_st_tag" name="site_tagline" type="text" class="regular-text" value="<?php echo esc_attr( (string) $s['site_tagline'] ); ?>" /></td></tr>
					<tr><th><label for="kq_st_desc">توضیحات متا</label></th><td><textarea id="kq_st_desc" name="site_description" rows="2" class="large-text"><?php echo esc_textarea( (string) $s['site_description'] ); ?></textarea></td></tr>
					<tr><th><label for="kq_st_phone">تلفن پشتیبانی</label></th><td><input id="kq_st_phone" name="contact_phone" type="text" dir="ltr" class="regular-text" value="<?php echo esc_attr( (string) $s['contact_phone'] ); ?>" /></td></tr>
					<tr><th><label for="kq_st_email">ایمیل پشتیبانی</label></th><td><input id="kq_st_email" name="contact_email" type="email" dir="ltr" class="regular-text" value="<?php echo esc_attr( (string) $s['contact_email'] ); ?>" /></td></tr>
					<tr><th><label for="kq_st_copy">متن کپی‌رایت</label></th><td><input id="kq_st_copy" name="copyright_text" type="text" class="large-text" value="<?php echo esc_attr( (string) $s['copyright_text'] ); ?>" /></td></tr>
					<tr><th>شبکه‌های اجتماعی</th><td>
						<p><input name="instagram" type="text" dir="ltr" placeholder="instagram" value="<?php echo esc_attr( (string) $s['instagram'] ); ?>" /> اینستاگرام</p>
						<p><input name="telegram" type="text" dir="ltr" placeholder="telegram" value="<?php echo esc_attr( (string) $s['telegram'] ); ?>" /> تلگرام</p>
						<p><input name="eitaa" type="text" dir="ltr" placeholder="eitaa" value="<?php echo esc_attr( (string) $s['eitaa'] ); ?>" /> ایتا</p>
						<p><input name="bale" type="text" dir="ltr" placeholder="bale" value="<?php echo esc_attr( (string) $s['bale'] ); ?>" /> بله</p>
					</td></tr>
					<tr>
						<th><label for="kq_st_wh">وب‌هوک CRM و امضای HMAC</label></th>
						<td>
							<p><input id="kq_st_wh" name="crm_webhook_url" type="url" dir="ltr" class="large-text" placeholder="https://crm.example.ir/webhook" value="<?php echo esc_attr( (string) $s['crm_webhook_url'] ); ?>" /></p>
							<?php if ( $const_wh_secret ) : ?>
								<p class="description" style="color:#0f766e;font-weight:600;">✓ کلید امضای وب‌هوک از طریق ثابت <code>KOJAQOM_WEBHOOK_SECRET</code> تعریف شده است.</p>
							<?php else : ?>
								<p><input name="crm_webhook_secret" type="password" dir="ltr" autocomplete="new-password" class="regular-text" placeholder="<?php echo $has_wh_secret ? '•••••••••••••••• (ذخیره‌شده با رمزنگاری)' : 'کلید اختصاصی امضای X-KojaQom-Signature (اختیاری)'; ?>" value="" /> کلید HMAC وب‌هوک</p>
								<?php if ( $has_wh_secret ) : ?>
									<p><label><input type="checkbox" name="clear_crm_webhook_secret" value="1" /> حذف کلید امضای وب‌هوک ذخیره‌شده</label></p>
								<?php endif; ?>
							<?php endif; ?>
						</td>
					</tr>
					<tr><th>پشتیبانی CDN / پراکسی (IP واقعی)</th><td><label><input type="checkbox" name="trusted_proxy_headers" value="1" <?php checked( ! empty( $s['trusted_proxy_headers'] ) ); ?> /> سایت پشت ابر آروان / کلودفلر است (تشخیص IP واقعی برای محدودیت نرخ و آمار کلیک‌ها)</label></td></tr>
					<tr>
						<th>ضدربات Cloudflare Turnstile (اختیاری)</th>
						<td>
							<?php if ( $const_ts_site ) : ?>
								<p class="description" style="color:#0f766e;font-weight:600;">✓ Site Key از طریق ثابت <code>KOJAQOM_TURNSTILE_SITE_KEY</code> تعریف شده است.</p>
							<?php else : ?>
								<p><input name="turnstile_site_key" type="text" dir="ltr" class="regular-text" placeholder="0x4AAAAAAA..." value="<?php echo esc_attr( (string) ( $s['turnstile_site_key'] ?? '' ) ); ?>" /> Site Key</p>
							<?php endif; ?>
							<?php if ( $const_ts_secret ) : ?>
								<p class="description" style="color:#0f766e;font-weight:600;">✓ Secret Key از طریق ثابت <code>KOJAQOM_TURNSTILE_SECRET_KEY</code> تعریف شده است.</p>
							<?php else : ?>
								<p><input name="turnstile_secret_key" type="password" dir="ltr" autocomplete="new-password" class="regular-text" placeholder="<?php echo $has_ts_secret ? '•••••••••••••••• (رمزنگاری و ذخیره‌شده)' : '0x4AAAAAAA...'; ?>" value="" /> Secret Key</p>
								<?php if ( $has_ts_secret ) : ?>
									<p><label><input type="checkbox" name="clear_turnstile_secret_key" value="1" /> حذف Secret Key ذخیره‌شده Turnstile</label></p>
								<?php endif; ?>
							<?php endif; ?>
							<p class="description">در صورت تنظیم هر دو کلید، ویجت ضدربات Turnstile به‌صورت خودکار روی فرم‌های ثبت مکان، تماس با ما، گزارش خطا، ثبت مالکیت و ورود پیامکی فعال می‌شود.</p>
						</td>
					</tr>
					<tr><th>فرم ثبت مکان عمومی</th><td><label><input type="checkbox" name="enable_submissions" value="1" <?php checked( ! empty( $s['enable_submissions'] ) ); ?> /> فعال‌سازی ثبت مکان توسط کاربران و صاحبان کسب‌وکار</label></td></tr>
					<tr><th>حذف کامل هنگام پاک‌کردن افزونه</th><td><label><input type="checkbox" name="delete_data_on_uninstall" value="1" <?php checked( $del_uninstall ); ?> /> پاک‌سازی کامل جداول و داده‌های کجاقم هنگام حذف (Uninstall) افزونه</label></td></tr>
				</table>
			</div>

			<div class="card" style="max-width:960px;margin-bottom:20px;">
				<h2>درگاه‌های پرداخت آنلاین (زرین‌پال و زیبال)</h2>
				<p class="description">تمامی کلیدهای مرچنت و رمزها هنگام ذخیره در دیتابیس با الگوریتم AES-256-GCM رمزنگاری می‌شوند.</p>
				<table class="form-table" role="presentation">
					<tr>
						<th>درگاه پیش‌فرض و تعرفه‌ها</th>
						<td>
							<p>
								درگاه پیش‌فرض:
								<select name="default_payment_gateway">
									<option value="zarinpal" <?php selected( (string) $s['default_payment_gateway'], 'zarinpal' ); ?>>زرین‌پال (ZarinPal)</option>
									<option value="zibal" <?php selected( (string) $s['default_payment_gateway'], 'zibal' ); ?>>زیبال (Zibal)</option>
								</select>
							</p>
							<p><strong>تعرفه ماهانه کسب‌وکارهای حضوری (تومان):</strong> برگزیده: <input name="featured_plan_price" type="number" value="<?php echo esc_attr( (string) $s['featured_plan_price'] ); ?>" style="width:130px;" /> &nbsp; VIP (پین طلایی نقشه): <input name="vip_plan_price" type="number" value="<?php echo esc_attr( (string) $s['vip_plan_price'] ); ?>" style="width:130px;" /></p>
							<p><strong>تعرفه ماهانه کسب‌وکارهای آنلاین قم (تومان):</strong> برگزیده آنلاین: <input name="online_featured_plan_price" type="number" value="<?php echo esc_attr( (string) ( $s['online_featured_plan_price'] ?? 650000 ) ); ?>" style="width:130px;" /> &nbsp; VIP آنلاین: <input name="online_vip_plan_price" type="number" value="<?php echo esc_attr( (string) ( $s['online_vip_plan_price'] ?? 1650000 ) ); ?>" style="width:130px;" /></p>
						</td>
					</tr>
					<tr>
						<th>درگاه پرداخت زرین‌پال (v4)</th>
						<td>
							<p><label><input type="checkbox" name="zarinpal_enabled" value="1" <?php checked( ! empty( $s['zarinpal_enabled'] ) ); ?> /> <strong>فعال‌سازی درگاه زرین‌پال</strong></label></p>
							<?php if ( $const_zp_merchant ) : ?>
								<p class="description" style="color:#0f766e;font-weight:600;">✓ Merchant ID از طریق ثابت <code>KOJAQOM_ZARINPAL_MERCHANT_ID</code> در <code>wp-config.php</code> تعریف شده است.</p>
							<?php else : ?>
								<p><input name="zarinpal_merchant_id" type="password" dir="ltr" autocomplete="new-password" class="regular-text" placeholder="<?php echo $has_zp_merchant ? '•••••••••••••••••••• (رمزنگاری و ذخیره‌شده)' : 'xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx'; ?>" value="" /> Merchant ID</p>
								<?php if ( $has_zp_merchant ) : ?>
									<p><label><input type="checkbox" name="clear_zarinpal_merchant_id" value="1" /> حذف Merchant ID ذخیره‌شده زرین‌پال</label></p>
								<?php endif; ?>
							<?php endif; ?>
							<p><label><input type="checkbox" name="zarinpal_sandbox" value="1" <?php checked( ! empty( $s['zarinpal_sandbox'] ) ); ?> /> حالت آزمایشی زرین‌پال (Sandbox)</label></p>
						</td>
					</tr>
					<tr>
						<th>درگاه پرداخت زیبال (v1)</th>
						<td>
							<p><label><input type="checkbox" name="zibal_enabled" value="1" <?php checked( ! empty( $s['zibal_enabled'] ) ); ?> /> <strong>فعال‌سازی درگاه زیبال</strong></label></p>
							<?php if ( $const_zb_merchant ) : ?>
								<p class="description" style="color:#0f766e;font-weight:600;">✓ Merchant زیبال از طریق ثابت <code>KOJAQOM_ZIBAL_MERCHANT</code> در <code>wp-config.php</code> تعریف شده است.</p>
							<?php else : ?>
								<p><input name="zibal_merchant" type="password" dir="ltr" autocomplete="new-password" class="regular-text" placeholder="<?php echo $has_zb_merchant ? '•••••••••••••••••••• (رمزنگاری و ذخیره‌شده)' : 'کد مرچنت زیبال (در حالت آزمایشی خالی بگذارید)'; ?>" value="" /> Merchant زیبال</p>
								<?php if ( $has_zb_merchant ) : ?>
									<p><label><input type="checkbox" name="clear_zibal_merchant" value="1" /> حذف Merchant ذخیره‌شده زیبال</label></p>
								<?php endif; ?>
							<?php endif; ?>
							<p><label><input type="checkbox" name="zibal_sandbox" value="1" <?php checked( ! empty( $s['zibal_sandbox'] ) ); ?> /> حالت آزمایشی زیبال (استفاده خودکار از مرچنت تست رسمی <code>zibal</code>)</label></p>
						</td>
					</tr>
				</table>
			</div>

			<?php
			$plan_matrix = function_exists( 'kojaqom_get_plan_entitlements' ) ? kojaqom_get_plan_entitlements() : array();
			?>
			<div class="card" style="max-width:1080px;margin-bottom:20px;">
				<h2>ماتریس دسترسی‌ها، سهمیه، مدت اعتبار و تیک‌های هر پلن (حضوری و آنلاین)</h2>
				<p class="description">تنظیمات زیر به‌صورت واقعی و سمت سرور روی درگاه پرداخت، پنل صاحبان کسب‌وکار، گالری تصاویر، شعب، کوپن‌های تخفیف و نمایش <strong>تیک طلایی / تیک آبی</strong> اعمال می‌شوند. با فعال کردن تیک طلایی روی هر پلن، صاحبان کسب‌وکار با خرید آن پلن به‌طور خودکار تیک طلایی را روی کارت و صفحه خود دریافت می‌کنند.</p>
				<div style="overflow-x:auto;">
					<table class="widefat striped" style="min-width:920px;">
						<thead>
							<tr>
								<th>نام پلن</th>
								<th style="width:88px;">مدت (روز)</th>
								<th style="width:92px;">سقف گالری</th>
								<th style="width:92px;">سقف شعب</th>
								<th style="width:98px;">تخفیف فعال</th>
								<th style="width:92px;text-align:center;">پاسخ دیدگاه</th>
								<th style="width:92px;text-align:center;">تیکت فوری</th>
								<th style="width:104px;text-align:center;color:#b45309;">★ تیک طلایی</th>
								<th style="width:104px;text-align:center;color:#0284c7;">✓ تیک آبی</th>
							</tr>
						</thead>
						<tbody>
							<?php foreach ( $plan_matrix as $tier_key => $tier ) :
								$is_on_tier = 0 === strpos( (string) $tier_key, 'online_' );
								?>
								<tr>
									<td>
										<strong><?php echo esc_html( (string) $tier['label'] ); ?></strong>
									</td>
									<td><input type="number" name="plan_entitlements[<?php echo esc_attr( $tier_key ); ?>][duration_days]" min="1" max="365" value="<?php echo esc_attr( (string) $tier['duration_days'] ); ?>" style="width:72px;" /></td>
									<td><input type="number" name="plan_entitlements[<?php echo esc_attr( $tier_key ); ?>][max_gallery]" min="0" max="30" value="<?php echo esc_attr( (string) $tier['max_gallery'] ); ?>" style="width:72px;" /></td>
									<td>
										<?php if ( $is_on_tier ) : ?>
											<input type="hidden" name="plan_entitlements[<?php echo esc_attr( $tier_key ); ?>][max_branches]" value="0" />
											<span class="description">۰ (آنلاین)</span>
										<?php else : ?>
											<input type="number" name="plan_entitlements[<?php echo esc_attr( $tier_key ); ?>][max_branches]" min="0" max="50" value="<?php echo esc_attr( (string) $tier['max_branches'] ); ?>" style="width:72px;" />
										<?php endif; ?>
									</td>
									<td><input type="number" name="plan_entitlements[<?php echo esc_attr( $tier_key ); ?>][max_offers]" min="0" max="30" value="<?php echo esc_attr( (string) $tier['max_offers'] ); ?>" style="width:72px;" /></td>
									<td style="text-align:center;"><input type="checkbox" name="plan_entitlements[<?php echo esc_attr( $tier_key ); ?>][can_reply_reviews]" value="1" <?php checked( ! empty( $tier['can_reply_reviews'] ) ); ?> /></td>
									<td style="text-align:center;"><input type="checkbox" name="plan_entitlements[<?php echo esc_attr( $tier_key ); ?>][can_urgent_ticket]" value="1" <?php checked( ! empty( $tier['can_urgent_ticket'] ) ); ?> /></td>
									<td style="text-align:center;"><input type="checkbox" name="plan_entitlements[<?php echo esc_attr( $tier_key ); ?>][has_gold_tick]" value="1" <?php checked( ! empty( $tier['has_gold_tick'] ) ); ?> /></td>
									<td style="text-align:center;"><input type="checkbox" name="plan_entitlements[<?php echo esc_attr( $tier_key ); ?>][has_blue_tick_included]" value="1" <?php checked( ! empty( $tier['has_blue_tick_included'] ) ); ?> /></td>
								</tr>
							<?php endforeach; ?>
						</tbody>
					</table>
				</div>
				<p class="description" style="margin-top:8px;">نکته: تیک آبی (کسب‌وکار تاییدشده) علاوه بر تنظیم بالا، با فعال کردن گزینه «احراز هویت / تاییدشده» در پرونده صاحب کسب‌وکار در CRM یا از داخل ویرایش هر مکان نیز نمایش داده می‌شود.</p>
			</div>

			<div class="card" style="max-width:960px;margin-bottom:20px;">
				<h2>سامانه پیامکی (ملی‌پیامک و کاوه‌نگار)</h2>
				<table class="form-table" role="presentation">
					<tr>
						<th>سرویس‌دهنده فعال پیامک</th>
						<td>
							<select name="sms_provider">
								<option value="" <?php selected( (string) $s['sms_provider'], '' ); ?>>— غیرفعال (فقط ایمیل) —</option>
								<option value="melipayamak" <?php selected( (string) $s['sms_provider'], 'melipayamak' ); ?>>ملی‌پیامک (Melipayamak)</option>
								<option value="kavenegar" <?php selected( (string) $s['sms_provider'], 'kavenegar' ); ?>>کاوه‌نگار (Kavenegar)</option>
							</select>
							<p style="margin-top:8px;">شماره موبایل مدیر جهت هشدارها: <input name="sms_admin_phone" type="text" dir="ltr" class="regular-text" placeholder="0912xxxxxxx" value="<?php echo esc_attr( (string) $s['sms_admin_phone'] ); ?>" /></p>
							<p>
								<label style="margin-left:14px;"><input type="checkbox" name="sms_events_lead" value="1" <?php checked( ! empty( $s['sms_events_lead'] ) ); ?> /> ثبت مکان، انتشار و تایید مالکیت</label>
								<label style="margin-left:14px;"><input type="checkbox" name="sms_events_ticket" value="1" <?php checked( ! empty( $s['sms_events_ticket'] ) ); ?> /> تیکت و پاسخ پشتیبانی</label>
								<label style="margin-left:14px;"><input type="checkbox" name="sms_events_payment" value="1" <?php checked( ! empty( $s['sms_events_payment'] ) ); ?> /> رسید پرداخت آنلاین</label>
								<label><input type="checkbox" name="sms_events_expiry" value="1" <?php checked( ! empty( $s['sms_events_expiry'] ) ); ?> /> یادآور انقضا و تمدید پکیج</label>
							</p>
						</td>
					</tr>
					<tr>
						<th>تنظیمات ملی‌پیامک</th>
						<td>
							<?php if ( $const_mp_user ) : ?>
								<p class="description" style="color:#0f766e;font-weight:600;">✓ نام کاربری از طریق <code>KOJAQOM_MELIPAYAMAK_USERNAME</code> تعریف شده است.</p>
							<?php else : ?>
								<p><input name="melipayamak_username" type="text" dir="ltr" class="regular-text" placeholder="نام کاربری ملی‌پیامک" value="<?php echo esc_attr( (string) $s['melipayamak_username'] ); ?>" /> نام کاربری</p>
							<?php endif; ?>
							<?php if ( $const_mp_pass ) : ?>
								<p class="description" style="color:#0f766e;font-weight:600;">✓ رمز عبور از طریق <code>KOJAQOM_MELIPAYAMAK_PASSWORD</code> تعریف شده است.</p>
							<?php else : ?>
								<p><input name="melipayamak_password" type="password" dir="ltr" autocomplete="new-password" class="regular-text" placeholder="<?php echo $has_mp_pass ? '•••••••••••••••• (رمزنگاری و ذخیره‌شده)' : 'رمز عبور / ApiKey ملی‌پیامک'; ?>" value="" /> رمز عبور</p>
								<?php if ( $has_mp_pass ) : ?>
									<p><label><input type="checkbox" name="clear_melipayamak_password" value="1" /> حذف رمز عبور ذخیره‌شده ملی‌پیامک</label></p>
								<?php endif; ?>
							<?php endif; ?>
							<p><input name="melipayamak_from" type="text" dir="ltr" class="regular-text" placeholder="50004000..." value="<?php echo esc_attr( (string) $s['melipayamak_from'] ); ?>" /> شماره خط ارسال‌کننده</p>
							<p><input name="melipayamak_body_id" type="text" dir="ltr" class="regular-text" placeholder="اختیاری (مثال: 123456)" value="<?php echo esc_attr( (string) $s['melipayamak_body_id'] ); ?>" /> کد متن خدماتی عمومی / پیش‌فرض (BaseServiceNumber)</p>
							<details style="margin-top:8px;padding:10px 12px;background:#f8fafc;border:1px solid #cbd5e1;border-radius:8px;">
								<summary style="cursor:pointer;font-weight:700;">کدهای پترن تفکیک‌شده بر اساس نوع رویداد (ملی‌پیامک — اختیاری)</summary>
								<p class="description" style="margin:6px 0 8px;">در صورت خالی بودن هر فیلد، از کد متن عمومی بالا یا ارسال معمولی با شماره خط استفاده می‌شود.</p>
								<p><input name="melipayamak_body_id_otp" type="text" dir="ltr" class="regular-text" placeholder="کد پترن ورود OTP" value="<?php echo esc_attr( (string) $s['melipayamak_body_id_otp'] ); ?>" /> ورود با کد پیامکی OTP <small class="description">(متغیر {0}: کد ۶ رقمی)</small></p>
								<p><input name="melipayamak_body_id_payment" type="text" dir="ltr" class="regular-text" placeholder="کد پترن رسید پرداخت" value="<?php echo esc_attr( (string) $s['melipayamak_body_id_payment'] ); ?>" /> رسید پرداخت موفق <small class="description">({0}: کد رهگیری، {1}: پکیج/مبلغ)</small></p>
								<p><input name="melipayamak_body_id_ticket" type="text" dir="ltr" class="regular-text" placeholder="کد پترن تیکت پشتیبانی" value="<?php echo esc_attr( (string) $s['melipayamak_body_id_ticket'] ); ?>" /> تیکت و پاسخ پشتیبانی <small class="description">({0}: شماره تیکت)</small></p>
								<p><input name="melipayamak_body_id_lead" type="text" dir="ltr" class="regular-text" placeholder="کد پترن ثبت/انتشار مکان" value="<?php echo esc_attr( (string) $s['melipayamak_body_id_lead'] ); ?>" /> ثبت، انتشار و تایید مکان <small class="description">({0}: نام مکان/فرستنده، {1}: شماره تماس)</small></p>
								<p><input name="melipayamak_body_id_expiry" type="text" dir="ltr" class="regular-text" placeholder="کد پترن یادآور انقضا" value="<?php echo esc_attr( (string) $s['melipayamak_body_id_expiry'] ); ?>" /> یادآوری و انقضای اشتراک <small class="description">({0}: نام پکیج، {1}: تاریخ انقضا)</small></p>
							</details>
						</td>
					</tr>
					<tr>
						<th>تنظیمات کاوه‌نگار</th>
						<td>
							<?php if ( $const_kv_key ) : ?>
								<p class="description" style="color:#0f766e;font-weight:600;">✓ کلید API کاوه‌نگار از طریق ثابت <code>KOJAQOM_KAVENEGAR_API_KEY</code> در <code>wp-config.php</code> تعریف شده است.</p>
							<?php else : ?>
								<p><input name="kavenegar_api_key" type="password" dir="ltr" autocomplete="new-password" class="regular-text" placeholder="<?php echo $has_kv_key ? '•••••••••••••••••••• (رمزنگاری و ذخیره‌شده)' : 'API Key کاوه‌نگار'; ?>" value="" /> API Key</p>
								<?php if ( $has_kv_key ) : ?>
									<p><label><input type="checkbox" name="clear_kavenegar_api_key" value="1" /> حذف API Key ذخیره‌شده کاوه‌نگار</label></p>
								<?php endif; ?>
							<?php endif; ?>
							<p><input name="kavenegar_sender" type="text" dir="ltr" class="regular-text" placeholder="10008663 یا خط اختصاصی" value="<?php echo esc_attr( (string) $s['kavenegar_sender'] ); ?>" /> شماره خط ارسال‌کننده</p>
							<p><input name="kavenegar_template" type="text" dir="ltr" class="regular-text" placeholder="اختیاری (نام الگوی Verify Lookup عمومی)" value="<?php echo esc_attr( (string) $s['kavenegar_template'] ); ?>" /> نام الگوی اعتبارسنجی عمومی / پیش‌فرض</p>
							<details style="margin-top:8px;padding:10px 12px;background:#f8fafc;border:1px solid #cbd5e1;border-radius:8px;">
								<summary style="cursor:pointer;font-weight:700;">نام الگوهای تفکیک‌شده بر اساس نوع رویداد (کاوه‌نگار Verify Lookup — اختیاری)</summary>
								<p class="description" style="margin:6px 0 8px;">فاصله داخل توکن‌ها به صورت خودکار امن‌سازی می‌شود. در صورت خالی بودن هر فیلد، از الگوی عمومی بالا یا ارسال معمولی استفاده می‌شود.</p>
								<p><input name="kavenegar_template_otp" type="text" dir="ltr" class="regular-text" placeholder="مثال: kojaqom-otp" value="<?php echo esc_attr( (string) $s['kavenegar_template_otp'] ); ?>" /> ورود با کد پیامکی OTP <small class="description">(token: کد ۶ رقمی)</small></p>
								<p><input name="kavenegar_template_payment" type="text" dir="ltr" class="regular-text" placeholder="مثال: kojaqom-payment" value="<?php echo esc_attr( (string) $s['kavenegar_template_payment'] ); ?>" /> رسید پرداخت موفق <small class="description">(token: کد رهگیری، token2: پکیج/مبلغ)</small></p>
								<p><input name="kavenegar_template_ticket" type="text" dir="ltr" class="regular-text" placeholder="مثال: kojaqom-ticket" value="<?php echo esc_attr( (string) $s['kavenegar_template_ticket'] ); ?>" /> تیکت و پاسخ پشتیبانی <small class="description">(token: شماره تیکت)</small></p>
								<p><input name="kavenegar_template_lead" type="text" dir="ltr" class="regular-text" placeholder="مثال: kojaqom-lead" value="<?php echo esc_attr( (string) $s['kavenegar_template_lead'] ); ?>" /> ثبت، انتشار و تایید مکان <small class="description">(token: نام مکان/فرستنده، token2: شماره تماس)</small></p>
								<p><input name="kavenegar_template_expiry" type="text" dir="ltr" class="regular-text" placeholder="مثال: kojaqom-expiry" value="<?php echo esc_attr( (string) $s['kavenegar_template_expiry'] ); ?>" /> یادآوری و انقضای اشتراک <small class="description">(token: نام پکیج، token2: تاریخ انقضا)</small></p>
							</details>
						</td>
					</tr>
				</table>
			</div>

			<div class="card" style="max-width:960px;margin-bottom:20px;border-right:4px solid #0284c7;">
				<h2>احراز هویت JWT برای WP REST API (موبایل و کلاینت‌های API)</h2>
				<p class="description">
					پیاده‌سازی استاندارد <strong>HS256</strong> سازگار با مسیرهای <code>/wp-json/jwt-auth/v1/token</code> و <code>/wp-json/jwt-auth/v1/token/validate</code> به همراه توکن تمدید چرخشی (<code>/wp-json/kojaqom/v1/jwt/refresh</code>)، لغو فوری (<code>/wp-json/kojaqom/v1/jwt/revoke</code>) و پروفایل (<code>/wp-json/kojaqom/v1/jwt/me</code>).
				</p>
				<?php
				$jwt_from_const = ( defined( 'JWT_AUTH_SECRET_KEY' ) && strlen( trim( (string) JWT_AUTH_SECRET_KEY ) ) >= 32 )
					|| ( defined( 'KOJAQOM_JWT_AUTH_SECRET_KEY' ) && strlen( trim( (string) KOJAQOM_JWT_AUTH_SECRET_KEY ) ) >= 32 );
				?>
				<table class="form-table" role="presentation">
					<tr>
						<th>وضعیت احراز هویت JWT</th>
						<td>
							<label><input type="checkbox" name="jwt_auth_enabled" value="1" <?php checked( ! isset( $s['jwt_auth_enabled'] ) || ! empty( $s['jwt_auth_enabled'] ) ); ?> /> <strong>فعال‌سازی احراز هویت Bearer JWT روی WP REST API</strong></label>
							<p class="description">
								<?php if ( $jwt_from_const ) : ?>
									<span style="color:#0f766e;font-weight:600;">✓ کلید امضای JWT از طریق ثابت <code>wp-config.php</code> تعریف شده است.</span>
								<?php else : ?>
									<span style="color:#0f766e;font-weight:600;">✓ کلید امضای ۹۶ کاراکتری تصادفی (CSPRNG) به صورت رمزنگاری‌شده (AES-256-GCM) در دیتابیس نگهداری می‌شود.</span>
								<?php endif; ?>
							</p>
						</td>
					</tr>
					<tr>
						<th>مدت اعتبار توکن‌ها</th>
						<td>
							اعتبار Access Token (دقیقه): <input type="number" name="jwt_access_ttl_minutes" min="5" max="1440" value="<?php echo esc_attr( (string) ( $s['jwt_access_ttl_minutes'] ?? 60 ) ); ?>" style="width:90px;" />
							&nbsp;&nbsp;
							اعتبار Refresh Token (روز): <input type="number" name="jwt_refresh_ttl_days" min="1" max="90" value="<?php echo esc_attr( (string) ( $s['jwt_refresh_ttl_days'] ?? 14 ) ); ?>" style="width:80px;" />
							<p class="description">توصیه امنیتی: Access Token کوتاه‌مدت (۶۰ دقیقه) و Refresh Token یک‌بارمصرف با چرخش خودکار (۱۴ روز). با تغییر رمز عبور کاربر، همه توکن‌های JWT او خودکار باطل می‌شوند.</p>
						</td>
					</tr>
					<tr>
						<th>دامنه‌های مجاز CORS (اختیاری)</th>
						<td>
							<textarea name="jwt_cors_origins" dir="ltr" rows="3" class="large-text" placeholder="https://app.kojaqom.ir&#10;https://m.kojaqom.ir"><?php echo esc_textarea( (string) ( $s['jwt_cors_origins'] ?? '' ) ); ?></textarea>
							<p class="description">هر خط یک Origin کامل (فقط <code>https://...</code>؛ استفاده از <code>*</code> به دلایل امنیتی مجاز نیست). برای اپلیکیشن موبایل بومی خالی بگذارید.</p>
						</td>
					</tr>
					<tr>
						<th>تنظیم هاست cPanel (Apache / LiteSpeed)</th>
						<td>
							<p class="description">در برخی هاست‌های اشتراکی cPanel، وب‌سرور Apache هدر <code>Authorization</code> را قبل از PHP حذف می‌کند. برای اطمینان از عملکرد بی‌نقص JWT این ۲ خط را در ابتدای فایل <code>.htaccess</code> وردپرس قرار دهید:</p>
							<pre dir="ltr" style="background:#0f172a;color:#e2e8f0;padding:10px 12px;border-radius:8px;overflow:auto;font-size:12px;">RewriteEngine On
RewriteCond %{HTTP:Authorization} ^(.*)
RewriteRule .* - [e=HTTP_AUTHORIZATION:%1]</pre>
						</td>
					</tr>
				</table>
			</div>

			<?php submit_button( 'ذخیره تمامی تنظیمات کجاقم' ); ?>
		</form>

		<?php if ( ! $jwt_from_const ) : ?>
			<div class="card" style="max-width:960px;margin-top:16px;">
				<h2>چرخش کلید امضای JWT (لغو سراسری تمام توکن‌ها)</h2>
				<p class="description">در صورت نیاز به خروج اجباری تمام اپلیکیشن‌ها و کلاینت‌های متصل به REST API، با کلیک روی دکمه زیر کلید امضای HS256 فوراً بازتولید می‌شود.</p>
				<form method="post" onsubmit="return confirm('آیا مطمئن هستید؟ تمامی توکن‌های JWT فعلی کاربران فوراً باطل خواهند شد.');">
					<?php wp_nonce_field( 'kojaqom_rotate_jwt_nonce' ); ?>
					<input type="hidden" name="kojaqom_admin_action" value="rotate_jwt_secret" />
					<button type="submit" class="button button-secondary">چرخش فوری کلید امضای JWT</button>
				</form>
			</div>
		<?php endif; ?>

		<div class="card" style="max-width:960px;margin-top:16px;">
			<h2>ارسال پیامک آزمایشی (تست اتصال ملی‌پیامک / کاوه‌نگار)</h2>
			<p class="description">ابتدا تنظیمات سامانه پیامکی بالا را ذخیره کنید، سپس شماره موبایل و نوع رویداد (یا الگوی خدماتی) را انتخاب و ارسال پیامک را تست نمایید. گزارش تمامی ارسال‌ها در تب «گزارش ممیزی و پیامک‌ها» ثبت می‌شود.</p>
			<form method="post" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
				<?php wp_nonce_field( 'kojaqom_test_sms_nonce' ); ?>
				<input type="hidden" name="kojaqom_admin_action" value="test_sms" />
				<input type="tel" name="test_sms_phone" dir="ltr" class="regular-text" required placeholder="0912xxxxxxx" value="<?php echo esc_attr( (string) $s['sms_admin_phone'] ); ?>" />
				<select name="test_sms_event">
					<option value="test_sms">ارسال معمولی / الگوی عمومی</option>
					<option value="auth.otp">الگوی ورود با کد پیامکی (OTP)</option>
					<option value="payment.verified">الگوی رسید پرداخت</option>
					<option value="ticket.owner_reply">الگوی پاسخ تیکت</option>
					<option value="lead.published">الگوی انتشار مکان</option>
					<option value="plan.expiring_soon">الگوی یادآور انقضا</option>
				</select>
				<button type="submit" class="button button-secondary">ارسال پیامک تست</button>
			</form>
		</div>

		<?php
		$map_cfg     = function_exists( 'kojaqom_get_map_settings' ) ? kojaqom_get_map_settings() : array();
		$map_presets = function_exists( 'kojaqom_get_qom_map_presets' ) ? kojaqom_get_qom_map_presets() : array();
		$map_packs   = function_exists( 'kojaqom_list_offline_map_packs' ) ? kojaqom_list_offline_map_packs() : array();
		$import_zips = function_exists( 'kojaqom_list_import_map_zips' ) ? kojaqom_list_import_map_zips() : array();
		$map_paths   = function_exists( 'kojaqom_get_offline_maps_paths' ) ? kojaqom_get_offline_maps_paths() : array( 'import_dir' => '' );
		?>
		<div id="kq-offline-map-manager" class="card" style="max-width:1080px;margin-top:20px;border-right:4px solid #0f766e;">
			<h2>سیستم نقشه استان قم و مدیریت نقشه آفلاین (مستقل از Leaflet + آپدیت ایمن بدون بهم‌خوردن پین‌ها)</h2>
			<p class="description">
				مختصات جغرافیایی (Lat/Lng) تمام مکان‌ها، رویدادها و شعب با استاندارد جهانی WGS84 ذخیره می‌شوند؛ بنابراین <strong>تغییر موتور نقشه، تغییر منبع کاشی‌ها و بروزرسانی نقشه آفلاین هرگز باعث جابه‌جایی یا بهم‌خوردن پین‌ها و نشانک‌های صفحات نمی‌شود</strong>.
			</p>

			<form method="post" style="margin-top:12px;">
				<?php wp_nonce_field( 'kojaqom_save_map_settings_nonce' ); ?>
				<input type="hidden" name="kojaqom_admin_action" value="save_map_settings" />
				<table class="form-table" role="presentation">
					<tr>
						<th>موتور نمایش نقشه در سایت</th>
						<td>
							<select name="map_cfg[engine]">
								<option value="leaflet" <?php selected( (string) ( $map_cfg['engine'] ?? 'leaflet' ), 'leaflet' ); ?>>Leaflet + MarkerCluster (کتابخانه لوکال داخل قالب)</option>
								<option value="native_offline" <?php selected( (string) ( $map_cfg['engine'] ?? 'leaflet' ), 'native_offline' ); ?>>موتور بومی نقشه آفلاین کجاقم (کاملاً مستقل و بدون بارگذاری Leaflet)</option>
							</select>
							<p class="description">در حالت «موتور بومی نقشه آفلاین کجاقم»، هیچ فایل خارجی یا Leaflet بارگذاری نمی‌شود و نقشه با کاشی‌های محلی هاست با سرعت بالا و حفظ کامل پین‌ها، پاپ‌آپ‌ها و انتخابگر موقعیت اجرا می‌گردد.</p>
						</td>
					</tr>
					<tr>
						<th>منبع کاشی‌های نقشه (Tiles)</th>
						<td>
							<select name="map_cfg[source]">
								<option value="leaflet_osm" <?php selected( (string) ( $map_cfg['source'] ?? 'leaflet_osm' ), 'leaflet_osm' ); ?>>آنلاین OpenStreetMap (پیش‌فرض)</option>
								<option value="offline_local" <?php selected( (string) ( $map_cfg['source'] ?? 'leaflet_osm' ), 'offline_local' ); ?>>کاملاً آفلاین — فقط از بسته نقشه دانلودشده روی هاست</option>
								<option value="offline_hybrid" <?php selected( (string) ( $map_cfg['source'] ?? 'leaflet_osm' ), 'offline_hybrid' ); ?>>ترکیبی هوشمند (اولویت با نقشه آفلاین هاست + پشتیبانی آنلاین برای زوم‌های بالاتر)</option>
								<option value="custom_xyz" <?php selected( (string) ( $map_cfg['source'] ?? 'leaflet_osm' ), 'custom_xyz' ); ?>>سرور کاشی سفارشی (XYZ دلخواه مانند سرور اختصاصی یا سرویس ایرانی)</option>
							</select>
						</td>
					</tr>
					<tr>
						<th>محدوده پوشش استان قم</th>
						<td>
							<select name="map_cfg[region_preset]">
								<?php foreach ( $map_presets as $pk => $pv ) : ?>
									<option value="<?php echo esc_attr( $pk ); ?>" <?php selected( (string) ( $map_cfg['region_preset'] ?? 'qom_province' ), $pk ); ?>><?php echo esc_html( (string) $pv['label'] ); ?></option>
								<?php endforeach; ?>
							</select>
							<p style="margin:6px 0 0;">
								<label><input type="checkbox" name="map_cfg[restrict_bounds]" value="1" <?php checked( ! empty( $map_cfg['restrict_bounds'] ) ); ?> /> محدود کردن حرکت نقشه به محدوده انتخابی (توصیه‌شده برای حالت تمام‌آفلاین)</label>
							</p>
						</td>
					</tr>
					<tr>
						<th>بازه زوم نقشه</th>
						<td>
							حداقل زوم: <input type="number" name="map_cfg[min_zoom]" min="5" max="16" value="<?php echo esc_attr( (string) ( $map_cfg['min_zoom'] ?? 8 ) ); ?>" style="width:68px;" />
							&nbsp; حداکثر زوم: <input type="number" name="map_cfg[max_zoom]" min="8" max="19" value="<?php echo esc_attr( (string) ( $map_cfg['max_zoom'] ?? 18 ) ); ?>" style="width:68px;" />
							&nbsp; زوم پیش‌فرض: <input type="number" name="map_cfg[default_zoom]" min="6" max="18" value="<?php echo esc_attr( (string) ( $map_cfg['default_zoom'] ?? 13 ) ); ?>" style="width:68px;" />
						</td>
					</tr>
					<tr>
						<th>آدرس کاشی سفارشی / جایگزین آنلاین</th>
						<td>
							<p><input type="url" name="map_cfg[custom_tile_url]" dir="ltr" class="large-text" placeholder="https://tiles.example.ir/{z}/{x}/{y}.png" value="<?php echo esc_attr( (string) ( $map_cfg['custom_tile_url'] ?? '' ) ); ?>" /><br/><small class="description">فقط در حالت «سرور کاشی سفارشی» استفاده می‌شود (الزاماً HTTPS و شامل {z}/{x}/{y}).</small></p>
							<p><input type="url" name="map_cfg[fallback_online_url]" dir="ltr" class="large-text" value="<?php echo esc_attr( (string) ( $map_cfg['fallback_online_url'] ?? 'https://tile.openstreetmap.org/{z}/{x}/{y}.png' ) ); ?>" /><br/><small class="description">نشانی پشتیبان برای حالت ترکیبی یا منبع دانلودر آفلاین.</small></p>
							<p><input type="text" name="map_cfg[custom_attribution]" class="regular-text" value="<?php echo esc_attr( (string) ( $map_cfg['custom_attribution'] ?? '' ) ); ?>" /> متن کپی‌رایت نقشه</p>
							<p><label><input type="checkbox" name="bump_map_version" value="1" /> تازه‌سازی کش مرورگر کاربران (تغییر شماره نسخه فعلی: <code><?php echo esc_html( (string) ( $map_cfg['map_version'] ?? '1' ) ); ?></code>)</label></p>
						</td>
					</tr>
				</table>
				<?php submit_button( 'ذخیره تنظیمات سیستم نقشه' ); ?>
			</form>

			<hr style="margin:20px 0;" />

			<h3>دانلود یا بروزرسانی خودکار بسته نقشه آفلاین استان قم و شهرهای اطراف</h3>
			<p class="description">بروزرسانی در یک پوشه نسخه جدید (<code>v-YYYYMMDD-HHMMSS</code>) و در دسته‌های کوچک انجام می‌شود تا در هاست cPanel تایم‌اوت رخ ندهد و نقشه فعلی سایت در طول آپدیت هیچ اختلالی نبیند.</p>
			<div id="kq-map-downloader-box" style="padding:14px;background:#f8fafc;border:1px solid #cbd5e1;border-radius:8px;margin-bottom:16px;"
				data-rest-url="<?php echo esc_url( rest_url( 'kojaqom/v1/' ) ); ?>"
				data-rest-nonce="<?php echo esc_attr( wp_create_nonce( 'wp_rest' ) ); ?>">
				<div style="display:flex;flex-wrap:wrap;gap:10px;align-items:end;">
					<div>
						<label style="display:block;font-weight:600;margin-bottom:4px;">محدوده جغرافیایی</label>
						<select id="kq-dl-preset">
							<?php foreach ( $map_presets as $pk => $pv ) : ?>
								<option value="<?php echo esc_attr( $pk ); ?>" <?php selected( (string) ( $map_cfg['region_preset'] ?? 'qom_province' ), $pk ); ?>><?php echo esc_html( (string) $pv['label'] ); ?></option>
							<?php endforeach; ?>
						</select>
					</div>
					<div>
						<label style="display:block;font-weight:600;margin-bottom:4px;">از زوم</label>
						<input id="kq-dl-minz" type="number" min="7" max="15" value="9" style="width:70px;" />
					</div>
					<div>
						<label style="display:block;font-weight:600;margin-bottom:4px;">تا زوم</label>
						<input id="kq-dl-maxz" type="number" min="7" max="15" value="12" style="width:70px;" />
					</div>
					<div>
						<label style="display:block;font-weight:600;margin-bottom:4px;">حالت پس از اتمام</label>
						<select id="kq-dl-activate-mode">
							<option value="offline_hybrid">فعال‌سازی در حالت ترکیبی (آفلاین + پشتیبان آنلاین)</option>
							<option value="offline_local">فعال‌سازی در حالت تمام‌آفلاین محلی</option>
							<option value="">فقط دانلود و ذخیره (فعال‌سازی دستی بعدی)</option>
						</select>
					</div>
					<div>
						<button type="button" class="button" id="kq-dl-estimate-btn">محاسبه حجم و تعداد کاشی</button>
						<button type="button" class="button button-primary" id="kq-dl-start-btn">شروع دانلود / بروزرسانی نقشه</button>
					</div>
				</div>
				<div id="kq-dl-status" style="margin-top:10px;font-weight:600;color:#0f766e;"></div>
				<div id="kq-dl-progress-wrap" hidden style="margin-top:8px;height:14px;background:#e2e8f0;border-radius:999px;overflow:hidden;">
					<div id="kq-dl-progress-bar" style="height:100%;width:0%;background:#0f766e;transition:width 0.2s;"></div>
				</div>
			</div>

			<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:14px;margin-bottom:18px;">
				<div style="padding:12px;background:#fff;border:1px solid #cbd5e1;border-radius:8px;">
					<h4 style="margin-top:0;">آپلود مستقیم بسته نقشه آفلاین (.zip)</h4>
					<p class="description">ساختار استاندارد داخل فایل ZIP باید شامل پوشه‌های <code>{z}/{x}/{y}.png</code> (یا jpg/webp) باشد.</p>
					<form method="post" enctype="multipart/form-data">
						<?php wp_nonce_field( 'kojaqom_upload_map_zip_nonce' ); ?>
						<input type="hidden" name="kojaqom_admin_action" value="upload_offline_map_zip" />
						<p><input type="file" name="map_pack_zip" accept=".zip" required /></p>
						<p><label><input type="checkbox" name="activate_after_extract" value="1" checked /> فعال‌سازی خودکار بلافاصله پس از استخراج</label></p>
						<button type="submit" class="button button-secondary">آپلود و استخراج بسته نقشه</button>
					</form>
				</div>

				<div style="padding:12px;background:#fff;border:1px solid #cbd5e1;border-radius:8px;">
					<h4 style="margin-top:0;">ایمپورت بسته حجیم از پوشه cPanel (برای نقشه کل استان با زوم بالا)</h4>
					<p class="description">فایل ZIP بسته نقشه را در مسیر <code>wp-content/uploads/kojaqom-maps/import/</code> قرار دهید تا بدون محدودیت حجم آپلود PHP نصب شود.</p>
					<?php if ( empty( $import_zips ) ) : ?>
						<p class="description">در حال حاضر هیچ فایل ZIP در پوشه import وجود ندارد.</p>
					<?php else : ?>
						<form method="post">
							<?php wp_nonce_field( 'kojaqom_import_map_zip_nonce' ); ?>
							<input type="hidden" name="kojaqom_admin_action" value="import_offline_map_zip" />
							<p>
								<select name="import_filename" required>
									<?php foreach ( $import_zips as $iz ) : ?>
										<option value="<?php echo esc_attr( $iz['filename'] ); ?>"><?php echo esc_html( $iz['filename'] . ' (' . $iz['size_mb'] . ' MB)' ); ?></option>
									<?php endforeach; ?>
								</select>
							</p>
							<p><label><input type="checkbox" name="activate_after_extract" value="1" checked /> فعال‌سازی خودکار پس از استخراج</label></p>
							<button type="submit" class="button button-secondary">استخراج از پوشه cPanel</button>
						</form>
					<?php endif; ?>
				</div>
			</div>

			<h3>نسخه‌های نصب‌شده نقشه آفلاین روی هاست (قابلیت بازگشت فوری / Rollback)</h3>
			<table class="widefat striped">
				<thead><tr><th>شناسه نسخه</th><th>تعداد کاشی</th><th>حجم (MB)</th><th>بازه زوم</th><th>وضعیت</th><th>عملیات</th></tr></thead>
				<tbody>
					<?php if ( empty( $map_packs ) ) : ?>
						<tr><td colspan="6">هنوز بسته نقشه آفلاینی روی هاست نصب نشده است. از دانلودر بالا یا آپلود ZIP برای ایجاد اولین نسخه استفاده کنید.</td></tr>
					<?php else : foreach ( $map_packs as $mp ) : ?>
						<tr>
							<td dir="ltr"><strong><?php echo esc_html( (string) $mp['id'] ); ?></strong></td>
							<td><?php echo esc_html( number_format_i18n( (int) $mp['tile_count'] ) ); ?></td>
							<td dir="ltr"><?php echo esc_html( (string) $mp['size_mb'] ); ?> MB</td>
							<td><?php echo esc_html( (string) $mp['zoom_range'] ); ?></td>
							<td><?php echo ! empty( $mp['is_active'] ) ? '<strong style="color:#0f766e;">✓ نسخه فعال فعلی</strong>' : 'آماده فعال‌سازی'; ?></td>
							<td>
								<?php if ( empty( $mp['is_active'] ) ) : ?>
									<form method="post" style="display:inline;">
										<?php wp_nonce_field( 'kojaqom_pack_action_nonce' ); ?>
										<input type="hidden" name="kojaqom_admin_action" value="activate_offline_map_pack" />
										<input type="hidden" name="pack_id" value="<?php echo esc_attr( (string) $mp['id'] ); ?>" />
										<input type="hidden" name="switch_source" value="offline_hybrid" />
										<button type="submit" class="button button-small button-primary">فعال‌سازی این نسخه</button>
									</form>
									<form method="post" style="display:inline;" onsubmit="return confirm('این نسخه نقشه آفلاین از روی هاست حذف شود؟');">
										<?php wp_nonce_field( 'kojaqom_pack_action_nonce' ); ?>
										<input type="hidden" name="kojaqom_admin_action" value="delete_offline_map_pack" />
										<input type="hidden" name="pack_id" value="<?php echo esc_attr( (string) $mp['id'] ); ?>" />
										<button type="submit" class="button button-small button-link-delete">حذف</button>
									</form>
								<?php else : ?>
									<span class="description">در حال سرویس‌دهی به سایت</span>
								<?php endif; ?>
							</td>
						</tr>
					<?php endforeach; endif; ?>
				</tbody>
			</table>
		</div>

		<script>
		(function () {
			var box = document.getElementById('kq-map-downloader-box');
			if (!box) return;
			var restUrl = box.getAttribute('data-rest-url');
			var nonce = box.getAttribute('data-rest-nonce');
			var presetEl = document.getElementById('kq-dl-preset');
			var minEl = document.getElementById('kq-dl-minz');
			var maxEl = document.getElementById('kq-dl-maxz');
			var modeEl = document.getElementById('kq-dl-activate-mode');
			var estBtn = document.getElementById('kq-dl-estimate-btn');
			var startBtn = document.getElementById('kq-dl-start-btn');
			var statusEl = document.getElementById('kq-dl-status');
			var progWrap = document.getElementById('kq-dl-progress-wrap');
			var progBar = document.getElementById('kq-dl-progress-bar');

			async function postRest(ep, payload) {
				var res = await fetch(restUrl + ep, {
					method: 'POST',
					headers: { 'Content-Type': 'application/json', 'X-WP-Nonce': nonce },
					body: JSON.stringify(payload)
				});
				return res.json();
			}

			if (estBtn) {
				estBtn.addEventListener('click', async function () {
					statusEl.textContent = 'در حال محاسبه تعداد کاشی‌ها...';
					var d = await postRest('admin/maps/estimate', {
						preset: presetEl.value,
						min_zoom: Number(minEl.value),
						max_zoom: Number(maxEl.value),
						include_list: 0
					});
					if (d && d.ok) {
						statusEl.textContent = 'تعداد کل کاشی‌ها: ' + d.total_tiles + ' عدد (حجم تقریبی: ' + d.est_mb + ' مگابایت)' + (d.capped ? ' — توجه: حداکثر سقف دانلود آنلاین ' + d.max_allowed + ' کاشی است؛ برای زوم بالاتر از آپلود ZIP استفاده کنید.' : '');
					} else {
						statusEl.textContent = (d && d.error) || 'خطا در محاسبه.';
					}
				});
			}

			if (startBtn) {
				startBtn.addEventListener('click', async function () {
					startBtn.disabled = true;
					progWrap.hidden = false;
					progBar.style.width = '2%';
					statusEl.textContent = 'در حال آماده‌سازی لیست کاشی‌های استان قم...';
					try {
						var inv = await postRest('admin/maps/estimate', {
							preset: presetEl.value,
							min_zoom: Number(minEl.value),
							max_zoom: Number(maxEl.value),
							include_list: 1
						});
						if (!inv || !inv.ok || !Array.isArray(inv.tiles) || inv.tiles.length === 0) {
							statusEl.textContent = (inv && inv.error) || 'لیست کاشی‌ها خالی است.';
							startBtn.disabled = false;
							return;
						}
						var packId = inv.pack_id;
						var tiles = inv.tiles;
						var total = tiles.length;
						var done = 0;
						var saved = 0;
						var failed = 0;
						var batchSize = 12;

						for (var i = 0; i < total; i += batchSize) {
							var slice = tiles.slice(i, i + batchSize);
							var r = await postRest('admin/maps/download-batch', {
								pack_id: packId,
								preset: presetEl.value,
								tiles: slice
							});
							done += slice.length;
							if (r && r.ok) {
								saved += Number(r.saved || 0) + Number(r.skipped || 0);
								failed += Number(r.failed || 0);
							} else {
								failed += slice.length;
							}
							var pct = Math.min(100, Math.round((done / total) * 100));
							progBar.style.width = pct + '%';
							statusEl.textContent = 'در حال دریافت بسته ' + packId + ': ' + done + ' از ' + total + ' (' + pct + '%) — ذخیره موفق: ' + saved + ' | ناموفق: ' + failed;
						}

						if (saved > 0 && modeEl && modeEl.value) {
							statusEl.textContent = 'در حال فعال‌سازی اتمی نسخه ' + packId + '...';
							var act = await postRest('admin/maps/activate-pack', {
								pack_id: packId,
								switch_source: modeEl.value
							});
							if (act && act.ok) {
								statusEl.textContent = 'بسته نقشه آفلاین ' + packId + ' با موفقیت دانلود و فعال شد! صفحه در حال تازه‌سازی است...';
								setTimeout(function () { window.location.reload(); }, 1000);
								return;
							}
						}
						statusEl.textContent = 'دانلود بسته ' + packId + ' تکمیل شد (ذخیره‌شده: ' + saved + '). برای مشاهده در جدول نسخه‌ها صفحه را تازه‌سازی کنید.';
						setTimeout(function () { window.location.reload(); }, 1200);
					} catch (e) {
						statusEl.textContent = 'خطای ارتباط با سرور هنگام دانلود نقشه.';
					}
					startBtn.disabled = false;
				});
			}
		})();
		</script>
	</div>
	<?php
}

/**
 * 8. Main Admin Only: Full RBAC Role Matrix & Per-User Permission Manager (`kojaqom-crm-permissions`).
 */
function kojaqom_admin_render_permissions(): void {
	if ( ! function_exists( 'kojaqom_is_main_admin' ) || ! kojaqom_is_main_admin() ) {
		wp_die( 'فقط ادمین اصلی سایت مجاز به مشاهده و ویرایش سطوح دسترسی است.' );
	}

	$active_tab     = isset( $_GET['tab'] ) ? sanitize_key( wp_unslash( $_GET['tab'] ) ) : 'roles';
	if ( ! in_array( $active_tab, array( 'roles', 'users', 'logs' ), true ) ) {
		$active_tab = 'roles';
	}

	$editable_roles = kojaqom_get_editable_roles_list();
	$editable_caps  = kojaqom_get_editable_capabilities();
	$all_wp_roles   = function_exists( 'wp_roles' ) ? (array) wp_roles()->role_names : array();
	$role_labels    = array(
		'administrator' => 'ادمین اصلی سایت (Administrator)',
		'editor'        => 'ویرایشگر وردپرس',
		'author'        => 'نویسنده وردپرس',
		'contributor'   => 'مشارکت‌کننده وردپرس',
		'subscriber'    => 'مشترک عادی',
	);
	foreach ( kojaqom_get_default_role_definitions() as $slug => $def ) {
		$role_labels[ $slug ] = $def['label'];
	}
	?>
	<div class="wrap">
		<h1>مدیریت کامل سطوح دسترسی و گزارش ممیزی / پیامک‌ها (ویژه ادمین اصلی)</h1>
		<?php kojaqom_admin_show_notice(); ?>

		<p class="description" style="margin-bottom:14px;">
			در این بخش می‌توانید دسترسی‌های تک‌تک نقش‌های سازمانی و همچنین <strong>سطح دسترسی اختصاصی هر کاربر به صورت جداگانه</strong> را ویرایش، اعطا یا محدود کنید و تاریخچه کامل تغییرات امنیتی و پیامک‌های ارسالی را مشاهده نمایید.
		</p>

		<h2 class="nav-tab-wrapper" style="margin-bottom:18px;">
			<a href="<?php echo esc_url( admin_url( 'admin.php?page=kojaqom-crm-permissions&tab=roles' ) ); ?>" class="nav-tab <?php echo 'roles' === $active_tab ? 'nav-tab-active' : ''; ?>">ماتریس دسترسی نقش‌ها</a>
			<a href="<?php echo esc_url( admin_url( 'admin.php?page=kojaqom-crm-permissions&tab=users' ) ); ?>" class="nav-tab <?php echo 'users' === $active_tab ? 'nav-tab-active' : ''; ?>">ویرایش سطح دسترسی افراد (کاربر به کاربر)</a>
			<a href="<?php echo esc_url( admin_url( 'admin.php?page=kojaqom-crm-permissions&tab=logs' ) ); ?>" class="nav-tab <?php echo 'logs' === $active_tab ? 'nav-tab-active' : ''; ?>">گزارش ممیزی و پیامک‌ها</a>
		</h2>

		<?php if ( 'roles' === $active_tab ) : ?>
			<form method="post">
				<?php wp_nonce_field( 'kojaqom_save_role_caps_nonce' ); ?>
				<input type="hidden" name="kojaqom_admin_action" value="save_role_caps" />
				<div style="overflow-x:auto;background:#fff;border:1px solid #cbd5e1;border-radius:8px;padding:12px;">
					<table class="wp-list-table widefat fixed striped">
						<thead>
							<tr>
								<th style="width:240px;">دسترسی (Capability)</th>
								<?php foreach ( $editable_roles as $r_slug => $r_label ) : ?>
									<th style="text-align:center;min-width:115px;">
										<strong><?php echo esc_html( $r_label ); ?></strong>
										<div><code style="font-size:10px;"><?php echo esc_html( $r_slug ); ?></code></div>
									</th>
								<?php endforeach; ?>
							</tr>
						</thead>
						<tbody>
							<?php
							$last_group = '';
							foreach ( $editable_caps as $cap_key => $cap_info ) :
								if ( $last_group !== $cap_info['group'] ) :
									$last_group  = $cap_info['group'];
									$group_title = 'crm' === $last_group ? 'دسترسی‌های سامانه، CRM و پرتال کجاقم' : 'دسترسی‌های محتوایی و تحریریه وردپرس';
									?>
									<tr style="background:#f0fdfa;">
										<td colspan="<?php echo esc_attr( (string) ( count( $editable_roles ) + 1 ) ); ?>">
											<strong style="color:#0f766e;"><?php echo esc_html( $group_title ); ?></strong>
										</td>
									</tr>
								<?php endif; ?>
								<tr>
									<td>
										<strong><?php echo esc_html( $cap_info['label'] ); ?></strong>
										<div class="description" style="font-size:11px;"><?php echo esc_html( $cap_info['desc'] ); ?></div>
									</td>
									<?php foreach ( array_keys( $editable_roles ) as $r_slug ) :
										$role_obj = get_role( $r_slug );
										$has_cap  = ( $role_obj instanceof WP_Role ) && ! empty( $role_obj->capabilities[ $cap_key ] );
										?>
										<td style="text-align:center;vertical-align:middle;">
											<input
												type="checkbox"
												name="role_caps[<?php echo esc_attr( $r_slug ); ?>][<?php echo esc_attr( $cap_key ); ?>]"
												value="1"
												<?php checked( $has_cap ); ?>
											/>
										</td>
									<?php endforeach; ?>
								</tr>
							<?php endforeach; ?>
						</tbody>
					</table>
				</div>
				<div style="display:flex;gap:12px;align-items:center;margin-top:14px;">
					<?php submit_button( 'ذخیره ماتریس سطوح دسترسی نقش‌ها', 'primary', 'submit', false ); ?>
				</div>
			</form>

			<form method="post" style="margin-top:16px;" onsubmit="return confirm('آیا مطمئن هستید که ۵ نقش اختصاصی کجاقم به تنظیمات پیش‌فرض بازنشانی شوند؟');">
				<?php wp_nonce_field( 'kojaqom_reset_role_caps_nonce' ); ?>
				<input type="hidden" name="kojaqom_admin_action" value="reset_role_caps" />
				<button type="submit" class="button">بازنشانی ۵ نقش کجاقم به حالت پیش‌فرض</button>
			</form>
		<?php elseif ( 'users' === $active_tab ) :
			$search      = isset( $_GET['s'] ) ? sanitize_text_field( wp_unslash( $_GET['s'] ) ) : '';
			$role_filter = isset( $_GET['role'] ) ? sanitize_key( wp_unslash( $_GET['role'] ) ) : '';
			$paged       = max( 1, absint( $_GET['paged'] ?? 1 ) );
			$per_page    = 20;

			$user_query_args = array(
				'number'      => $per_page,
				'offset'      => ( $paged - 1 ) * $per_page,
				'orderby'     => 'ID',
				'order'       => 'DESC',
				'count_total' => true,
			);
			if ( '' !== $search ) {
				$user_query_args['search']         = '*' . $search . '*';
				$user_query_args['search_columns'] = array( 'user_login', 'user_email', 'display_name' );
			}
			if ( '' !== $role_filter && isset( $all_wp_roles[ $role_filter ] ) ) {
				$user_query_args['role'] = $role_filter;
			}

			$uq          = new WP_User_Query( $user_query_args );
			$users       = $uq->get_results();
			$total_users = (int) $uq->get_total();
			$total_pages = max( 1, (int) ceil( $total_users / $per_page ) );
			$current_uid = get_current_user_id();
			?>
			<form method="get" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:16px;">
				<input type="hidden" name="page" value="kojaqom-crm-permissions" />
				<input type="hidden" name="tab" value="users" />
				<input type="search" name="s" value="<?php echo esc_attr( $search ); ?>" placeholder="جستجوی نام، نام کاربری یا ایمیل..." class="regular-text" />
				<select name="role">
					<option value="">همه نقش‌ها</option>
					<?php foreach ( $all_wp_roles as $r_slug => $r_name ) : ?>
						<option value="<?php echo esc_attr( $r_slug ); ?>" <?php selected( $role_filter, $r_slug ); ?>><?php echo esc_html( $role_labels[ $r_slug ] ?? (string) $r_name ); ?></option>
					<?php endforeach; ?>
				</select>
				<button type="submit" class="button">فیلتر افراد</button>
				<?php if ( '' !== $search || '' !== $role_filter ) : ?>
					<a class="button" href="<?php echo esc_url( admin_url( 'admin.php?page=kojaqom-crm-permissions&tab=users' ) ); ?>">حذف فیلتر</a>
				<?php endif; ?>
				<span style="margin-right:auto;color:#64748b;">مجموع: <?php echo esc_html( number_format_i18n( $total_users ) ); ?> کاربر</span>
			</form>

			<table class="wp-list-table widefat fixed striped">
				<thead>
					<tr>
						<th style="width:55px;">#</th>
						<th style="width:220px;">نام و مشخصات کاربر</th>
						<th style="width:190px;">نقش فعلی</th>
						<th>تنظیم نقش و دسترسی‌های اختصاصی فرد</th>
					</tr>
				</thead>
				<tbody>
					<?php if ( empty( $users ) ) : ?>
						<tr><td colspan="4">کاربری با این مشخصات یافت نشد.</td></tr>
					<?php else : foreach ( $users as $u ) :
						if ( ! ( $u instanceof WP_User ) ) {
							continue;
						}
						$u_roles     = (array) $u->roles;
						$primary_r   = ! empty( $u_roles ) ? (string) reset( $u_roles ) : 'subscriber';
						$role_obj    = get_role( $primary_r );
						$allow_count = 0;
						$deny_count  = 0;
						foreach ( array_keys( $editable_caps ) as $ck ) {
							if ( array_key_exists( $ck, (array) $u->caps ) ) {
								if ( ! empty( $u->caps[ $ck ] ) ) {
									++$allow_count;
								} else {
									++$deny_count;
								}
							}
						}
						$is_self = ( (int) $u->ID === $current_uid );
						?>
						<tr>
							<td>#<?php echo esc_html( (string) $u->ID ); ?></td>
							<td>
								<strong><?php echo esc_html( $u->display_name ); ?></strong>
								<div dir="ltr"><small><?php echo esc_html( $u->user_login ); ?></small></div>
								<div dir="ltr"><small style="color:#64748b;"><?php echo esc_html( $u->user_email ); ?></small></div>
							</td>
							<td>
								<strong><?php echo esc_html( $role_labels[ $primary_r ] ?? $primary_r ); ?></strong>
								<?php if ( $allow_count > 0 || $deny_count > 0 ) : ?>
									<div style="margin-top:4px;font-size:11px;color:#0f766e;">
										<?php echo esc_html( sprintf( 'اختصاصی: +%d مجاز / -%d محدود', $allow_count, $deny_count ) ); ?>
									</div>
								<?php endif; ?>
							</td>
							<td>
								<?php if ( $is_self ) : ?>
									<span class="description" style="color:#0f766e;font-weight:600;">✓ حساب کاربری فعلی شما (ادمین اصلی با دسترسی کامل و قفل‌شده در برابر حذف دسترسی)</span>
								<?php else : ?>
									<details>
										<summary style="cursor:pointer;font-weight:600;color:#0f766e;">ویرایش نقش و تمامی دسترسی‌های فردی ▾</summary>
										<form method="post" style="margin-top:12px;padding:12px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;" onsubmit="var r=this.querySelector('select[name=user_role]');if(r && (r.value==='administrator' || '<?php echo esc_js( $primary_r ); ?>'==='administrator')){return confirm('آیا از تغییر سطح دسترسی ادمین اصلی برای این کاربر اطمینان دارید؟');}return true;">
											<?php wp_nonce_field( 'kojaqom_update_user_perms_nonce' ); ?>
											<input type="hidden" name="kojaqom_admin_action" value="update_user_permissions" />
											<input type="hidden" name="target_user_id" value="<?php echo esc_attr( (string) $u->ID ); ?>" />
											<input type="hidden" name="return_s" value="<?php echo esc_attr( $search ); ?>" />
											<input type="hidden" name="return_role" value="<?php echo esc_attr( $role_filter ); ?>" />
											<input type="hidden" name="return_paged" value="<?php echo esc_attr( (string) $paged ); ?>" />

											<p style="margin-top:0;">
												<label><strong>نقش اصلی کاربر:</strong>
													<select name="user_role" style="margin-right:8px;">
														<?php foreach ( $all_wp_roles as $r_slug => $r_name ) : ?>
															<option value="<?php echo esc_attr( $r_slug ); ?>" <?php selected( $primary_r, $r_slug ); ?>><?php echo esc_html( $role_labels[ $r_slug ] ?? (string) $r_name ); ?></option>
														<?php endforeach; ?>
													</select>
												</label>
											</p>

											<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:8px;margin:10px 0;">
												<?php foreach ( $editable_caps as $cap_key => $cap_info ) :
													$current_mode = 'inherit';
													if ( array_key_exists( $cap_key, (array) $u->caps ) ) {
														$current_mode = ! empty( $u->caps[ $cap_key ] ) ? 'allow' : 'deny';
													}
													$role_has = ( $role_obj instanceof WP_Role ) && ! empty( $role_obj->capabilities[ $cap_key ] );
													?>
													<div style="background:#fff;border:1px solid #e2e8f0;border-radius:6px;padding:8px;">
														<div style="font-weight:600;font-size:12px;margin-bottom:4px;"><?php echo esc_html( $cap_info['label'] ); ?></div>
														<select name="user_caps[<?php echo esc_attr( $cap_key ); ?>]" style="width:100%;font-size:12px;">
															<option value="inherit" <?php selected( $current_mode, 'inherit' ); ?>>
																ارث‌بری از نقش (<?php echo $role_has ? 'دارد ✓' : 'ندارد ✕'; ?>)
															</option>
															<option value="allow" <?php selected( $current_mode, 'allow' ); ?>>اعطای دسترسی اختصاصی (مجاز ✓)</option>
															<option value="deny" <?php selected( $current_mode, 'deny' ); ?>>لغو و مسدود کردن اختصاصی (غیرمجاز ✕)</option>
														</select>
													</div>
												<?php endforeach; ?>
											</div>

											<button type="submit" class="button button-primary">ذخیره سطح دسترسی این کاربر</button>
										</form>
									</details>
								<?php endif; ?>
							</td>
						</tr>
					<?php endforeach; endif; ?>
				</tbody>
			</table>

			<?php if ( $total_pages > 1 ) : ?>
				<div class="tablenav"><div class="tablenav-pages">
					<?php for ( $i = 1; $i <= $total_pages; $i++ ) :
						$url = add_query_arg( array( 'page' => 'kojaqom-crm-permissions', 'tab' => 'users', 's' => $search, 'role' => $role_filter, 'paged' => $i ), admin_url( 'admin.php' ) );
						?>
						<a class="button <?php echo $i === $paged ? 'button-primary' : ''; ?>" href="<?php echo esc_url( $url ); ?>"><?php echo esc_html( kojaqom_fa_digits( (string) $i ) ); ?></a>
					<?php endfor; ?>
				</div></div>
			<?php endif; ?>
		<?php else :
			global $wpdb;
			$t          = kojaqom_get_tables();
			$log_filter = isset( $_GET['log_type'] ) ? sanitize_key( wp_unslash( $_GET['log_type'] ) ) : '';
			$paged      = max( 1, absint( $_GET['paged'] ?? 1 ) );
			$per_page   = 25;
			$offset     = ( $paged - 1 ) * $per_page;

			if ( in_array( $log_filter, array( 'audit', 'sms' ), true ) ) {
				$total_logs = (int) $wpdb->get_var( $wpdb->prepare( "SELECT COUNT(*) FROM {$t['logs']} WHERE log_type = %s", $log_filter ) );
				$log_rows   = $wpdb->get_results( $wpdb->prepare( "SELECT * FROM {$t['logs']} WHERE log_type = %s ORDER BY id DESC LIMIT %d OFFSET %d", $log_filter, $per_page, $offset ) );
			} else {
				$total_logs = (int) $wpdb->get_var( "SELECT COUNT(*) FROM {$t['logs']}" );
				$log_rows   = $wpdb->get_results( $wpdb->prepare( "SELECT * FROM {$t['logs']} ORDER BY id DESC LIMIT %d OFFSET %d", $per_page, $offset ) );
			}
			$log_pages = max( 1, (int) ceil( $total_logs / $per_page ) );
			?>
			<form method="get" style="display:flex;gap:8px;align-items:center;margin-bottom:14px;">
				<input type="hidden" name="page" value="kojaqom-crm-permissions" />
				<input type="hidden" name="tab" value="logs" />
				<select name="log_type">
					<option value="" <?php selected( $log_filter, '' ); ?>>همه گزارش‌ها (ممیزی + پیامک)</option>
					<option value="audit" <?php selected( $log_filter, 'audit' ); ?>>فقط گزارش ممیزی امنیتی (Audit)</option>
					<option value="sms" <?php selected( $log_filter, 'sms' ); ?>>فقط گزارش ارسال پیامک (SMS)</option>
				</select>
				<button type="submit" class="button">فیلتر گزارش</button>
				<span style="margin-right:auto;color:#64748b;">مجموع: <?php echo esc_html( number_format_i18n( $total_logs ) ); ?> رویداد</span>
			</form>

			<table class="wp-list-table widefat fixed striped">
				<thead>
					<tr>
						<th style="width:90px;">نوع</th>
						<th style="width:130px;">رویداد / سرویس</th>
						<th style="width:120px;">مخاطب / شناسه</th>
						<th style="width:90px;">وضعیت</th>
						<th>شرح و جزئیات</th>
						<th style="width:125px;">انجام‌دهنده</th>
						<th style="width:135px;">تاریخ (شمسی)</th>
					</tr>
				</thead>
				<tbody>
					<?php if ( empty( $log_rows ) ) : ?>
						<tr><td colspan="7">هنوز هیچ گزارشی ثبت نشده است.</td></tr>
					<?php else : foreach ( (array) $log_rows as $lr ) : ?>
						<tr>
							<td><strong><?php echo 'sms' === $lr->log_type ? 'پیامک' : 'ممیزی امنیتی'; ?></strong></td>
							<td>
								<code><?php echo esc_html( (string) $lr->event_key ); ?></code>
								<?php if ( ! empty( $lr->provider ) ) : ?><div><small><?php echo esc_html( (string) $lr->provider ); ?></small></div><?php endif; ?>
							</td>
							<td dir="ltr">
								<?php echo esc_html( (string) ( $lr->recipient ?: '—' ) ); ?>
								<?php if ( ! empty( $lr->ref_id ) ) : ?><div><small>#<?php echo esc_html( (string) $lr->ref_id ); ?></small></div><?php endif; ?>
							</td>
							<td>
								<span style="color:<?php echo 'failed' === $lr->status ? '#b91c1c' : '#0f766e'; ?>;font-weight:600;">
									<?php echo esc_html( kojaqom_label( 'log_status', (string) $lr->status ) ); ?>
								</span>
							</td>
							<td>
								<div><?php echo esc_html( (string) $lr->summary ); ?></div>
								<?php if ( ! empty( $lr->details ) ) : ?><small style="color:#64748b;"><?php echo esc_html( (string) $lr->details ); ?></small><?php endif; ?>
							</td>
							<td><?php echo esc_html( (string) ( $lr->actor_name ?: 'سیستم' ) ); ?></td>
							<td><?php echo esc_html( kojaqom_jdate( (string) $lr->created_at, true ) ); ?></td>
						</tr>
					<?php endforeach; endif; ?>
				</tbody>
			</table>

			<?php if ( $log_pages > 1 ) : ?>
				<div class="tablenav"><div class="tablenav-pages">
					<?php for ( $i = 1; $i <= $log_pages; $i++ ) :
						$url = add_query_arg( array( 'page' => 'kojaqom-crm-permissions', 'tab' => 'logs', 'log_type' => $log_filter, 'paged' => $i ), admin_url( 'admin.php' ) );
						?>
						<a class="button <?php echo $i === $paged ? 'button-primary' : ''; ?>" href="<?php echo esc_url( $url ); ?>"><?php echo esc_html( kojaqom_fa_digits( (string) $i ) ); ?></a>
					<?php endfor; ?>
				</div></div>
			<?php endif; ?>
		<?php endif; ?>
	</div>
	<?php
}
