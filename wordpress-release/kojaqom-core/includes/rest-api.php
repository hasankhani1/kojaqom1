<?php
/**
 * REST API endpoints (`kojaqom/v1`) for search, bookmarks lookup, nearby geo queries,
 * lead tracking, public place submissions, error reports, contact form, Business Portal,
 * plan payments, and CRM operations.
 *
 * @package KojaQomCore
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

add_action(
	'rest_api_init',
	static function (): void {
		$ns = 'kojaqom/v1';

		// Public: Search, Filter & Bookmarks IDs lookup.
		register_rest_route(
			$ns,
			'/places',
			array(
				'methods'             => WP_REST_Server::READABLE,
				'callback'            => 'kojaqom_rest_get_places',
				'permission_callback' => '__return_true',
			)
		);

		// Public: Nearby places using Haversine SQL.
		register_rest_route(
			$ns,
			'/places/(?P<id>\d+)/nearby',
			array(
				'methods'             => WP_REST_Server::READABLE,
				'callback'            => 'kojaqom_rest_get_nearby_places',
				'permission_callback' => '__return_true',
			)
		);

		// Public: Track lead clicks (phone / map / social / bookmark / view).
		register_rest_route(
			$ns,
			'/places/(?P<id>\d+)/track',
			array(
				'methods'             => WP_REST_Server::CREATABLE,
				'callback'            => 'kojaqom_rest_track_place_event',
				'permission_callback' => '__return_true',
			)
		);

		// Public: Submit new place / business claim (creates CRM Lead).
		register_rest_route(
			$ns,
			'/submissions',
			array(
				'methods'             => WP_REST_Server::CREATABLE,
				'callback'            => 'kojaqom_rest_create_submission',
				'permission_callback' => '__return_true',
			)
		);

		// Public: Report error on place (creates CRM support ticket).
		register_rest_route(
			$ns,
			'/reports',
			array(
				'methods'             => WP_REST_Server::CREATABLE,
				'callback'            => 'kojaqom_rest_create_report',
				'permission_callback' => '__return_true',
			)
		);

		// Public: Contact Us form -> logs into `kojaqom_communications`.
		register_rest_route(
			$ns,
			'/contact',
			array(
				'methods'             => WP_REST_Server::CREATABLE,
				'callback'            => 'kojaqom_rest_create_contact_message',
				'permission_callback' => '__return_true',
			)
		);

		// Public: Claim ownership of an unclaimed place -> creates CRM lead.
		register_rest_route(
			$ns,
			'/claims',
			array(
				'methods'             => WP_REST_Server::CREATABLE,
				'callback'            => 'kojaqom_rest_create_claim_request',
				'permission_callback' => '__return_true',
			)
		);

		// Logged-in User: Sync bookmarks to user meta across devices.
		register_rest_route(
			$ns,
			'/bookmarks',
			array(
				array(
					'methods'             => WP_REST_Server::READABLE,
					'callback'            => 'kojaqom_rest_get_user_bookmarks',
					'permission_callback' => 'is_user_logged_in',
				),
				array(
					'methods'             => WP_REST_Server::CREATABLE,
					'callback'            => 'kojaqom_rest_save_user_bookmarks',
					'permission_callback' => 'is_user_logged_in',
				),
			)
		);

		// Business Portal (Owner Authenticated): Add, Update & Delete Branch.
		register_rest_route(
			$ns,
			'/portal/branches',
			array(
				'methods'             => WP_REST_Server::CREATABLE,
				'callback'            => 'kojaqom_rest_portal_add_branch',
				'permission_callback' => static function (): bool {
					return is_user_logged_in() && ( current_user_can( 'kojaqom_access_portal' ) || current_user_can( 'kojaqom_access_crm' ) );
				},
			)
		);
		register_rest_route(
			$ns,
			'/portal/branches/(?P<id>\d+)/update',
			array(
				'methods'             => WP_REST_Server::CREATABLE,
				'callback'            => 'kojaqom_rest_portal_update_branch',
				'permission_callback' => static function (): bool {
					return is_user_logged_in() && ( current_user_can( 'kojaqom_access_portal' ) || current_user_can( 'kojaqom_access_crm' ) );
				},
			)
		);
		register_rest_route(
			$ns,
			'/portal/branches/(?P<id>\d+)/delete',
			array(
				'methods'             => WP_REST_Server::CREATABLE,
				'callback'            => 'kojaqom_rest_portal_delete_branch',
				'permission_callback' => static function (): bool {
					return is_user_logged_in() && ( current_user_can( 'kojaqom_access_portal' ) || current_user_can( 'kojaqom_access_crm' ) );
				},
			)
		);

		// Business Portal (Owner Authenticated): Open Support Ticket.
		register_rest_route(
			$ns,
			'/portal/tickets',
			array(
				'methods'             => WP_REST_Server::CREATABLE,
				'callback'            => 'kojaqom_rest_portal_create_ticket',
				'permission_callback' => static function (): bool {
					return is_user_logged_in() && ( current_user_can( 'kojaqom_access_portal' ) || current_user_can( 'kojaqom_access_crm' ) );
				},
			)
		);

		// Business Portal (Owner Authenticated): Reply to an existing owned Ticket.
		register_rest_route(
			$ns,
			'/portal/tickets/(?P<id>\d+)/reply',
			array(
				'methods'             => WP_REST_Server::CREATABLE,
				'callback'            => 'kojaqom_rest_portal_reply_ticket',
				'permission_callback' => static function (): bool {
					return is_user_logged_in() && ( current_user_can( 'kojaqom_access_portal' ) || current_user_can( 'kojaqom_access_crm' ) );
				},
			)
		);

		// Authenticated Regular User: Submit Violation Report / Support Ticket.
		register_rest_route(
			$ns,
			'/user/tickets',
			array(
				'methods'             => WP_REST_Server::CREATABLE,
				'callback'            => 'kojaqom_rest_user_create_ticket',
				'permission_callback' => static function (): bool {
					return is_user_logged_in();
				},
			)
		);

		// Authenticated Regular User: Reply to their own submitted Ticket.
		register_rest_route(
			$ns,
			'/user/tickets/(?P<id>\d+)/reply',
			array(
				'methods'             => WP_REST_Server::CREATABLE,
				'callback'            => 'kojaqom_rest_user_reply_ticket',
				'permission_callback' => static function (): bool {
					return is_user_logged_in();
				},
			)
		);

		// Business Portal (Owner Authenticated): Official Review Reply (ownership verified).
		register_rest_route(
			$ns,
			'/portal/reviews/(?P<id>\d+)/reply',
			array(
				'methods'             => WP_REST_Server::CREATABLE,
				'callback'            => 'kojaqom_rest_portal_reply_review',
				'permission_callback' => static function (): bool {
					return is_user_logged_in() && ( current_user_can( 'kojaqom_access_portal' ) || current_user_can( 'kojaqom_access_crm' ) );
				},
			)
		);

		// Business Portal (Owner Authenticated): Initiate Online Plan Upgrade Payment.
		register_rest_route(
			$ns,
			'/portal/checkout',
			array(
				'methods'             => WP_REST_Server::CREATABLE,
				'callback'            => 'kojaqom_rest_portal_checkout',
				'permission_callback' => static function (): bool {
					return is_user_logged_in() && ( current_user_can( 'kojaqom_access_portal' ) || current_user_can( 'kojaqom_access_crm' ) );
				},
			)
		);

		// Business Portal (Owner Authenticated): Direct Place Info Update (ownership verified).
		register_rest_route(
			$ns,
			'/portal/places/(?P<id>\d+)',
			array(
				'methods'             => WP_REST_Server::CREATABLE,
				'callback'            => 'kojaqom_rest_portal_update_place',
				'permission_callback' => static function (): bool {
					return is_user_logged_in() && ( current_user_can( 'kojaqom_access_portal' ) || current_user_can( 'kojaqom_access_crm' ) );
				},
			)
		);

		// Business Portal (Owner Authenticated): Upload or Delete Featured/Gallery Photo (ownership verified).
		register_rest_route(
			$ns,
			'/portal/places/(?P<id>\d+)/media',
			array(
				'methods'             => WP_REST_Server::CREATABLE,
				'callback'            => 'kojaqom_rest_portal_upload_place_media',
				'permission_callback' => static function (): bool {
					return is_user_logged_in() && ( current_user_can( 'kojaqom_access_portal' ) || current_user_can( 'kojaqom_access_crm' ) );
				},
			)
		);
		register_rest_route(
			$ns,
			'/portal/places/(?P<id>\d+)/media/delete',
			array(
				'methods'             => WP_REST_Server::CREATABLE,
				'callback'            => 'kojaqom_rest_portal_delete_place_media',
				'permission_callback' => static function (): bool {
					return is_user_logged_in() && ( current_user_can( 'kojaqom_access_portal' ) || current_user_can( 'kojaqom_access_crm' ) );
				},
			)
		);

		// Business Portal (Owner Authenticated): Create & Delete Timed Discounts / Coupons.
		register_rest_route(
			$ns,
			'/portal/offers',
			array(
				'methods'             => WP_REST_Server::CREATABLE,
				'callback'            => 'kojaqom_rest_portal_create_offer',
				'permission_callback' => static function (): bool {
					return is_user_logged_in() && ( current_user_can( 'kojaqom_access_portal' ) || current_user_can( 'kojaqom_access_crm' ) );
				},
			)
		);
		register_rest_route(
			$ns,
			'/portal/offers/(?P<id>\d+)/update',
			array(
				'methods'             => WP_REST_Server::CREATABLE,
				'callback'            => 'kojaqom_rest_portal_update_offer',
				'permission_callback' => static function (): bool {
					return is_user_logged_in() && ( current_user_can( 'kojaqom_access_portal' ) || current_user_can( 'kojaqom_access_crm' ) );
				},
			)
		);
		register_rest_route(
			$ns,
			'/portal/offers/(?P<id>\d+)/delete',
			array(
				'methods'             => WP_REST_Server::CREATABLE,
				'callback'            => 'kojaqom_rest_portal_delete_offer',
				'permission_callback' => static function (): bool {
					return is_user_logged_in() && ( current_user_can( 'kojaqom_access_portal' ) || current_user_can( 'kojaqom_access_crm' ) );
				},
			)
		);

		// Public: Track coupon code copy/usage click (rate-limited + IP dedup).
		register_rest_route(
			$ns,
			'/offers/(?P<id>\d+)/copy',
			array(
				'methods'             => WP_REST_Server::CREATABLE,
				'callback'            => 'kojaqom_rest_track_offer_copy',
				'permission_callback' => '__return_true',
			)
		);

		// Public: Native Citizen Registration (works even when WP default users_can_register is off).
		register_rest_route(
			$ns,
			'/auth/register',
			array(
				'methods'             => WP_REST_Server::CREATABLE,
				'callback'            => 'kojaqom_rest_auth_register',
				'permission_callback' => '__return_true',
			)
		);

		// Public: SMS OTP Login (Request & Verify) powered by Melipayamak / Kavenegar.
		register_rest_route(
			$ns,
			'/auth/otp-request',
			array(
				'methods'             => WP_REST_Server::CREATABLE,
				'callback'            => 'kojaqom_rest_auth_otp_request',
				'permission_callback' => '__return_true',
			)
		);
		register_rest_route(
			$ns,
			'/auth/otp-verify',
			array(
				'methods'             => WP_REST_Server::CREATABLE,
				'callback'            => 'kojaqom_rest_auth_otp_verify',
				'permission_callback' => '__return_true',
			)
		);

		// Authenticated Citizen Account: Profile/Password update & Verified Mobile linking.
		register_rest_route(
			$ns,
			'/account/profile',
			array(
				'methods'             => WP_REST_Server::CREATABLE,
				'callback'            => 'kojaqom_rest_account_update_profile',
				'permission_callback' => static function (): bool {
					return is_user_logged_in();
				},
			)
		);
		register_rest_route(
			$ns,
			'/account/mobile-verify',
			array(
				'methods'             => WP_REST_Server::CREATABLE,
				'callback'            => 'kojaqom_rest_account_mobile_verify',
				'permission_callback' => static function (): bool {
					return is_user_logged_in();
				},
			)
		);

		// CRM Admin: Offline Qom Map Pack Estimator, Batch Downloader & Atomic Activator.
		register_rest_route(
			$ns,
			'/admin/maps/estimate',
			array(
				'methods'             => WP_REST_Server::CREATABLE,
				'callback'            => 'kojaqom_rest_admin_maps_estimate',
				'permission_callback' => static function (): bool {
					return current_user_can( 'kojaqom_manage_settings' );
				},
			)
		);
		register_rest_route(
			$ns,
			'/admin/maps/download-batch',
			array(
				'methods'             => WP_REST_Server::CREATABLE,
				'callback'            => 'kojaqom_rest_admin_maps_download_batch',
				'permission_callback' => static function (): bool {
					return current_user_can( 'kojaqom_manage_settings' );
				},
			)
		);
		register_rest_route(
			$ns,
			'/admin/maps/activate-pack',
			array(
				'methods'             => WP_REST_Server::CREATABLE,
				'callback'            => 'kojaqom_rest_admin_maps_activate_pack',
				'permission_callback' => static function (): bool {
					return current_user_can( 'kojaqom_manage_settings' );
				},
			)
		);

		// CRM Admin: Update Lead Pipeline Stage.
		register_rest_route(
			$ns,
			'/crm/leads/(?P<id>\d+)/stage',
			array(
				'methods'             => WP_REST_Server::CREATABLE,
				'callback'            => 'kojaqom_rest_crm_update_lead_stage',
				'permission_callback' => static function (): bool {
					return current_user_can( 'kojaqom_manage_leads' );
				},
			)
		);

		// Display Pages Content CMS (Read & Write restricted strictly to kojaqom_manage_settings).
		register_rest_route(
			$ns,
			'/pages-content',
			array(
				array(
					'methods'             => WP_REST_Server::READABLE,
					'callback'            => 'kojaqom_rest_get_pages_content',
					'permission_callback' => static function (): bool {
						return current_user_can( 'kojaqom_manage_settings' );
					},
				),
				array(
					'methods'             => WP_REST_Server::CREATABLE,
					'callback'            => 'kojaqom_rest_update_pages_content',
					'permission_callback' => static function (): bool {
						return current_user_can( 'kojaqom_manage_settings' );
					},
				),
			)
		);
	}
);

/**
 * Validate hidden anti-spam honeypot field on public POST requests.
 */
function kojaqom_check_honeypot( WP_REST_Request $request ): bool {
	$hp = trim( (string) $request->get_param( '_kq_hp' ) );
	return '' === $hp;
}

/**
 * Resolve client IP address safely (supports optional trusted proxy headers for ArvanCloud/Cloudflare).
 */
function kojaqom_get_client_ip(): string {
	$settings = function_exists( 'kojaqom_get_site_settings' ) ? kojaqom_get_site_settings() : array();
	if ( ! empty( $settings['trusted_proxy_headers'] ) ) {
		foreach ( array( 'HTTP_AR_REAL_IP', 'HTTP_CF_CONNECTING_IP', 'HTTP_X_REAL_IP', 'HTTP_X_FORWARDED_FOR' ) as $hdr ) {
			if ( empty( $_SERVER[ $hdr ] ) ) {
				continue;
			}
			$raw  = sanitize_text_field( wp_unslash( (string) $_SERVER[ $hdr ] ) );
			$list = array_map( 'trim', explode( ',', $raw ) );
			foreach ( $list as $cand ) {
				if ( filter_var( $cand, FILTER_VALIDATE_IP ) ) {
					return $cand;
				}
			}
		}
	}

	$remote = isset( $_SERVER['REMOTE_ADDR'] ) ? sanitize_text_field( wp_unslash( (string) $_SERVER['REMOTE_ADDR'] ) ) : '';
	return filter_var( $remote, FILTER_VALIDATE_IP ) ? $remote : 'unknown';
}

/**
 * Simple transient-based IP rate limiter for public POST routes.
 */
function kojaqom_check_rate_limit( string $bucket, int $max_requests = 15, int $window_seconds = 300 ): bool {
	$ip  = kojaqom_get_client_ip();
	$key = 'kq_rl_' . md5( $bucket . '|' . $ip );
	$cnt = (int) get_transient( $key );
	if ( $cnt >= $max_requests ) {
		return false;
	}
	set_transient( $key, $cnt + 1, $window_seconds );
	return true;
}

/**
 * GET /kojaqom/v1/places (supports SQL bounding-box, SQL Haversine radius, and pagination).
 */
function kojaqom_rest_get_places( WP_REST_Request $request ): WP_REST_Response {
	if ( ! kojaqom_check_rate_limit( 'places_query', 120, 60 ) ) {
		return new WP_REST_Response( array( 'error' => 'تعداد درخواست‌های جستجو بیش از حد مجاز است. لطفاً کمی صبر کنید.' ), 429 );
	}
	global $wpdb;
	$t = kojaqom_get_tables();

	$q            = mb_substr( sanitize_text_field( (string) $request->get_param( 'q' ) ), 0, 120 );
	$cat          = sanitize_title( (string) $request->get_param( 'category' ) );
	$neighborhood = sanitize_title( (string) $request->get_param( 'neighborhood' ) );
	$place_type   = sanitize_key( (string) $request->get_param( 'place_type' ) );
	$ids_param    = sanitize_text_field( (string) $request->get_param( 'ids' ) );
	$open_now     = ! empty( $request->get_param( 'open_now' ) );
	$featured     = ! empty( $request->get_param( 'featured' ) );
	$lat          = $request->get_param( 'lat' );
	$lng          = $request->get_param( 'lng' );
	$radius_km    = max( 0.5, min( 100.0, (float) ( $request->get_param( 'radius' ) ?: 25 ) ) );
	$page         = max( 1, absint( $request->get_param( 'page' ) ?: 1 ) );
	$per_page     = max( 1, min( 250, absint( $request->get_param( 'per_page' ) ?: 200 ) ) );
	$min_lat      = $request->get_param( 'min_lat' );
	$max_lat      = $request->get_param( 'max_lat' );
	$min_lng      = $request->get_param( 'min_lng' );
	$max_lng      = $request->get_param( 'max_lng' );

	$args = array(
		'post_type'      => 'kojaqom_place',
		'post_status'    => 'publish',
		'posts_per_page' => $per_page,
		'paged'          => $page,
	);

	$geo_distances = array();

	if ( '' !== $ids_param ) {
		$id_list = array_filter( array_map( 'absint', explode( ',', $ids_param ) ) );
		if ( empty( $id_list ) ) {
			return new WP_REST_Response( array( 'count' => 0, 'page' => 1, 'total' => 0, 'items' => array() ), 200 );
		}
		$args['post__in'] = array_slice( $id_list, 0, 50 );
		$args['orderby']  = 'post__in';
	} elseif ( is_numeric( $lat ) && is_numeric( $lng ) ) {
		// SQL Haversine pre-filter directly against indexed `place_geo` table.
		$geo_rows = $wpdb->get_results(
			$wpdb->prepare(
				"SELECT g.place_id,
				 (6371 * ACOS(LEAST(1.0, COS(RADIANS(%f)) * COS(RADIANS(g.lat)) * COS(RADIANS(g.lng) - RADIANS(%f)) + SIN(RADIANS(%f)) * SIN(RADIANS(g.lat))))) AS distance_km
				 FROM {$t['place_geo']} g
				 INNER JOIN {$wpdb->posts} p ON p.ID = g.place_id
				 WHERE p.post_status = 'publish' AND p.post_type = 'kojaqom_place'
				   AND (g.place_type <> 'online_business' OR EXISTS (SELECT 1 FROM {$wpdb->postmeta} pm_hp WHERE pm_hp.post_id = g.place_id AND pm_hp.meta_key = '_kojaqom_has_physical_address' AND pm_hp.meta_value = '1'))
				 HAVING distance_km <= %f
				 ORDER BY distance_km ASC
				 LIMIT 500",
				(float) $lat,
				(float) $lng,
				(float) $lat,
				$radius_km
			)
		);
		$geo_ids = array();
		foreach ( (array) $geo_rows as $gr ) {
			$pid                   = (int) $gr->place_id;
			$geo_ids[]             = $pid;
			$geo_distances[ $pid ] = round( (float) $gr->distance_km, 2 );
		}
		if ( empty( $geo_ids ) ) {
			return new WP_REST_Response( array( 'count' => 0, 'page' => $page, 'total' => 0, 'items' => array() ), 200 );
		}
		$args['post__in'] = $geo_ids;
		$args['orderby']  = 'post__in';
	} elseif ( is_numeric( $min_lat ) && is_numeric( $max_lat ) && is_numeric( $min_lng ) && is_numeric( $max_lng ) ) {
		// SQL viewport bounding-box filter against indexed `place_geo(lat, lng)` (includes physical-address online businesses).
		$bbox_ids = $wpdb->get_col(
			$wpdb->prepare(
				"SELECT g.place_id FROM {$t['place_geo']} g
				 WHERE (g.place_type <> 'online_business' OR EXISTS (SELECT 1 FROM {$wpdb->postmeta} pm_hp WHERE pm_hp.post_id = g.place_id AND pm_hp.meta_key = '_kojaqom_has_physical_address' AND pm_hp.meta_value = '1'))
				   AND g.lat BETWEEN %f AND %f AND g.lng BETWEEN %f AND %f
				 ORDER BY g.is_promoted DESC, g.rating DESC LIMIT 500",
				(float) $min_lat,
				(float) $max_lat,
				(float) $min_lng,
				(float) $max_lng
			)
		);
		if ( empty( $bbox_ids ) ) {
			return new WP_REST_Response( array( 'count' => 0, 'page' => $page, 'total' => 0, 'items' => array() ), 200 );
		}
		$args['post__in'] = array_map( 'intval', (array) $bbox_ids );
	}

	if ( '' !== $q ) {
		$args['s'] = $q;
	}

	$tax_query = array();
	if ( '' !== $cat ) {
		$tax_query[] = array(
			'taxonomy' => 'place_category',
			'field'    => 'slug',
			'terms'    => $cat,
		);
	}
	if ( '' !== $neighborhood ) {
		$tax_query[] = array(
			'taxonomy' => 'place_neighborhood',
			'field'    => 'slug',
			'terms'    => $neighborhood,
		);
	}
	if ( ! empty( $tax_query ) ) {
		$args['tax_query'] = $tax_query;
	}

	$meta_query = array();
	if ( $featured ) {
		$meta_query[] = array(
			'key'   => '_kojaqom_is_featured',
			'value' => '1',
		);
	}
	if ( in_array( $place_type, array( 'landmark', 'business', 'online_business', 'service' ), true ) ) {
		$meta_query[] = array(
			'key'   => '_kojaqom_place_type',
			'value' => $place_type,
		);
	}
	if ( ! empty( $meta_query ) ) {
		$args['meta_query'] = $meta_query;
	}

	if ( function_exists( 'kojaqom_get_hidden_or_blocked_place_ids' ) ) {
		$blocked_ids = kojaqom_get_hidden_or_blocked_place_ids();
		if ( ! empty( $blocked_ids ) ) {
			if ( ! empty( $args['post__in'] ) && is_array( $args['post__in'] ) ) {
				$args['post__in'] = array_values( array_diff( array_map( 'intval', $args['post__in'] ), $blocked_ids ) );
				if ( empty( $args['post__in'] ) ) {
					return new WP_REST_Response( array( 'count' => 0, 'page' => $page, 'total' => 0, 'items' => array() ), 200 );
				}
			} else {
				$args['post__not_in'] = $blocked_ids;
			}
		}
	}

	$total_found = 0;
	if ( $open_now && function_exists( 'kojaqom_core_is_place_open_now' ) ) {
		$id_args                           = $args;
		$id_args['posts_per_page']         = -1;
		$id_args['paged']                  = 1;
		$id_args['fields']                 = 'ids';
		$id_args['no_found_rows']          = true;
		$id_args['update_post_term_cache'] = false;
		$id_args['update_post_meta_cache'] = true;
		$candidate_ids                     = get_posts( $id_args );
		$open_ids                          = array();
		foreach ( $candidate_ids as $cand_id ) {
			if ( kojaqom_core_is_place_open_now( (int) $cand_id ) ) {
				$open_ids[] = (int) $cand_id;
			}
		}
		$total_found = count( $open_ids );
		$page_ids    = array_slice( $open_ids, ( $page - 1 ) * $per_page, $per_page );
		if ( empty( $page_ids ) ) {
			return new WP_REST_Response( array( 'count' => 0, 'total' => $total_found, 'page' => $page, 'items' => array() ), 200 );
		}
		$posts_to_hydrate = get_posts(
			array(
				'post_type'      => 'kojaqom_place',
				'post_status'    => 'publish',
				'post__in'       => $page_ids,
				'orderby'        => 'post__in',
				'posts_per_page' => count( $page_ids ),
				'no_found_rows'  => true,
			)
		);
	} else {
		$query            = new WP_Query( $args );
		$posts_to_hydrate = $query->posts;
		$total_found      = (int) $query->found_posts;
	}

	$items = array();

	foreach ( $posts_to_hydrate as $p ) {
		$is_open = $open_now ? true : ( function_exists( 'kojaqom_core_is_place_open_now' ) ? kojaqom_core_is_place_open_now( $p->ID ) : true );

		$p_lat = (float) ( get_post_meta( $p->ID, '_kojaqom_lat', true ) ?: 34.6416 );
		$p_lng = (float) ( get_post_meta( $p->ID, '_kojaqom_lng', true ) ?: 50.8789 );

		$distance_km = $geo_distances[ $p->ID ] ?? null;
		if ( null === $distance_km && is_numeric( $lat ) && is_numeric( $lng ) ) {
			$distance_km = round( kojaqom_haversine_km( (float) $lat, (float) $lng, $p_lat, $p_lng ), 2 );
		}

		$cats           = wp_get_post_terms( $p->ID, 'place_category', array( 'fields' => 'names' ) );
		$hoods          = wp_get_post_terms( $p->ID, 'place_neighborhood', array( 'fields' => 'names' ) );
		$img            = function_exists( 'kojaqom_get_card_image' )
			? kojaqom_get_card_image( $p->ID )
			: ( get_the_post_thumbnail_url( $p, 'medium_large' ) ?: '' );
		$comments_count = (int) get_comments_number( $p->ID );
		$raw_rating     = (float) get_post_meta( $p->ID, '_kojaqom_rating', true );
		$rating_val     = ( $raw_rating >= 1.0 && $raw_rating <= 5.0 ) ? round( $raw_rating, 1 ) : 0.0;

		$item_type    = (string) ( get_post_meta( $p->ID, '_kojaqom_place_type', true ) ?: 'business' );
		$item_scope   = (string) get_post_meta( $p->ID, '_kojaqom_delivery_scope', true );
		$item_ticks   = function_exists( 'kojaqom_get_place_ticks' )
			? kojaqom_get_place_ticks( (int) $p->ID )
			: array( 'blue' => false, 'gold' => false );
		$active_offs  = function_exists( 'kojaqom_get_active_offers_for_place' )
			? kojaqom_get_active_offers_for_place( (int) $p->ID, 3 )
			: array();

		$items[] = array(
			'id'                  => $p->ID,
			'title'               => get_the_title( $p ),
			'url'                 => get_permalink( $p ),
			'excerpt'             => wp_strip_all_tags( get_the_excerpt( $p ) ),
			'image'               => $img,
			'place_type'          => $item_type,
			'is_online'           => 'online_business' === $item_type,
			'delivery_scope'      => $item_scope,
			'lat'                 => $p_lat,
			'lng'                 => $p_lng,
			'rating'              => $rating_val,
			'comments_count'      => $comments_count,
			'open_now'            => $is_open,
			'is_featured'         => (bool) get_post_meta( $p->ID, '_kojaqom_is_featured', true ),
			'is_promoted'         => (bool) get_post_meta( $p->ID, '_kojaqom_is_promoted', true ),
			'blue_tick'           => ! empty( $item_ticks['blue'] ),
			'gold_tick'           => ! empty( $item_ticks['gold'] ),
			'active_offers_count' => count( $active_offs ),
			'address'             => (string) get_post_meta( $p->ID, '_kojaqom_address', true ),
			'phone'               => (string) get_post_meta( $p->ID, '_kojaqom_phone', true ),
			'category'            => is_array( $cats ) && ! empty( $cats ) ? $cats[0] : '',
			'neighborhood'        => is_array( $hoods ) && ! empty( $hoods ) ? $hoods[0] : ( 'online_business' === $item_type ? 'کسب‌وکار آنلاین قم' : '' ),
			'distance_km'         => $distance_km,
		);
	}

	return new WP_REST_Response(
		array(
			'count' => count( $items ),
			'total' => $total_found,
			'page'  => $page,
			'items' => $items,
		),
		200
	);
}

/**
 * Haversine distance calculation in kilometers.
 */
function kojaqom_haversine_km( float $lat1, float $lng1, float $lat2, float $lng2 ): float {
	$r    = 6371.0;
	$dlat = deg2rad( $lat2 - $lat1 );
	$dlng = deg2rad( $lng2 - $lng1 );
	$a    = sin( $dlat / 2 ) * sin( $dlat / 2 ) + cos( deg2rad( $lat1 ) ) * cos( deg2rad( $lat2 ) ) * sin( $dlng / 2 ) * sin( $dlng / 2 );
	return $r * 2 * atan2( sqrt( $a ), sqrt( 1 - $a ) );
}

/**
 * GET /kojaqom/v1/places/{id}/nearby
 */
function kojaqom_rest_get_nearby_places( WP_REST_Request $request ): WP_REST_Response {
	global $wpdb;
	$place_id  = absint( $request['id'] );
	$is_online = 'online_business' === (string) get_post_meta( $place_id, '_kojaqom_place_type', true );
	$has_phys  = '1' === (string) get_post_meta( $place_id, '_kojaqom_has_physical_address', true );
	if ( ( $is_online && ! $has_phys ) || ( function_exists( 'kojaqom_is_place_publicly_unavailable' ) && kojaqom_is_place_publicly_unavailable( $place_id ) ) ) {
		return new WP_REST_Response( array( 'items' => array() ), 200 );
	}
	$lat = (float) get_post_meta( $place_id, '_kojaqom_lat', true );
	$lng = (float) get_post_meta( $place_id, '_kojaqom_lng', true );

	if ( ! $lat || ! $lng ) {
		return new WP_REST_Response( array( 'items' => array() ), 200 );
	}

	$t          = kojaqom_get_tables();
	$hidden_ids = function_exists( 'kojaqom_get_hidden_or_blocked_place_ids' ) ? kojaqom_get_hidden_or_blocked_place_ids() : array();
	$rows       = $wpdb->get_results(
		$wpdb->prepare(
			"SELECT g.place_id, g.lat, g.lng, g.rating,
			 (6371 * ACOS(LEAST(1.0, COS(RADIANS(%f)) * COS(RADIANS(g.lat)) * COS(RADIANS(g.lng) - RADIANS(%f)) + SIN(RADIANS(%f)) * SIN(RADIANS(g.lat))))) AS distance_km
			 FROM {$t['place_geo']} g
			 INNER JOIN {$wpdb->posts} p ON p.ID = g.place_id
			 WHERE p.post_status = 'publish' AND p.post_type = 'kojaqom_place'
			   AND (g.place_type <> 'online_business' OR EXISTS (SELECT 1 FROM {$wpdb->postmeta} pm_hp WHERE pm_hp.post_id = g.place_id AND pm_hp.meta_key = '_kojaqom_has_physical_address' AND pm_hp.meta_value = '1'))
			   AND g.place_id != %d
			 ORDER BY distance_km ASC
			 LIMIT 12",
			$lat,
			$lng,
			$lat,
			$place_id
		)
	);

	$items = array();
	foreach ( (array) $rows as $row ) {
		$pid = (int) $row->place_id;
		if ( in_array( $pid, $hidden_ids, true ) ) {
			continue;
		}
		$items[] = array(
			'id'          => $pid,
			'title'       => get_the_title( $pid ),
			'url'         => get_permalink( $pid ),
			'rating'      => (float) $row->rating,
			'distance_km' => round( (float) $row->distance_km, 2 ),
		);
		if ( count( $items ) >= 4 ) {
			break;
		}
	}

	return new WP_REST_Response( array( 'items' => $items ), 200 );
}

/**
 * POST /kojaqom/v1/places/{id}/track
 */
function kojaqom_rest_track_place_event( WP_REST_Request $request ): WP_REST_Response {
	if ( ! kojaqom_check_rate_limit( 'track', 60, 300 ) ) {
		return new WP_REST_Response( array( 'error' => 'rate_limited' ), 429 );
	}

	global $wpdb;
	$place_id = absint( $request['id'] );
	$metric   = sanitize_key( (string) $request->get_param( 'metric' ) );

	$column_map = array(
		'phone'    => 'phone_clicks',
		'map'      => 'map_clicks',
		'social'   => 'social_clicks',
		'bookmark' => 'bookmarks_count',
		'view'     => 'views_count',
	);

	if ( ! isset( $column_map[ $metric ] ) || 'kojaqom_place' !== get_post_type( $place_id ) || 'publish' !== get_post_status( $place_id ) ) {
		return new WP_REST_Response( array( 'error' => 'invalid_metric' ), 400 );
	}
	if ( function_exists( 'kojaqom_is_place_publicly_unavailable' ) && kojaqom_is_place_publicly_unavailable( $place_id ) ) {
		return new WP_REST_Response( array( 'error' => 'place_unavailable' ), 403 );
	}

	if ( in_array( $metric, array( 'view', 'phone', 'map', 'social' ), true ) && function_exists( 'kojaqom_record_place_metric' ) ) {
		$recorded = kojaqom_record_place_metric( $place_id, $metric, true );
		return new WP_REST_Response(
			array(
				'ok'    => true,
				'dedup' => ! $recorded,
			),
			200
		);
	}

	// Bookmark counter with IP deduplication.
	$ip      = kojaqom_get_client_ip();
	$dedup_k = 'kq_trk_' . md5( $ip . '|' . $place_id . '|bookmark' );
	if ( get_transient( $dedup_k ) ) {
		return new WP_REST_Response( array( 'ok' => true, 'dedup' => true ), 200 );
	}
	set_transient( $dedup_k, 1, 120 );

	$t      = kojaqom_get_tables();
	$exists = $wpdb->get_var( $wpdb->prepare( "SELECT place_id FROM {$t['place_geo']} WHERE place_id = %d", $place_id ) );
	if ( ! $exists ) {
		kojaqom_sync_place_geo_row( $place_id );
	}
	$wpdb->query( $wpdb->prepare( "UPDATE {$t['place_geo']} SET `bookmarks_count` = `bookmarks_count` + 1 WHERE place_id = %d", $place_id ) );

	return new WP_REST_Response( array( 'ok' => true ), 200 );
}

/**
 * POST /kojaqom/v1/submissions
 */
function kojaqom_rest_create_submission( WP_REST_Request $request ): WP_REST_Response {
	$settings = kojaqom_get_site_settings();
	if ( empty( $settings['enable_submissions'] ) ) {
		return new WP_REST_Response( array( 'error' => 'ثبت مکان جدید در حال حاضر غیرفعال است.' ), 403 );
	}
	if ( ! kojaqom_check_honeypot( $request ) ) {
		return new WP_REST_Response( array( 'ok' => true, 'message' => 'درخواست ثبت شد.' ), 201 );
	}
	if ( ! kojaqom_check_rate_limit( 'submission', 10, 600 ) ) {
		return new WP_REST_Response( array( 'error' => 'تعداد درخواست‌های شما بیش از حد مجاز است. دقایقی دیگر تلاش کنید.' ), 429 );
	}
	if ( function_exists( 'kojaqom_verify_turnstile_token' ) && ! kojaqom_verify_turnstile_token( (string) $request->get_param( 'cf-turnstile-response' ) ) ) {
		return new WP_REST_Response( array( 'error' => 'تایید امنیتی (ضدربات) نامعتبر است. لطفاً مجدداً تلاش کنید.' ), 400 );
	}

	$business_name  = mb_substr( sanitize_text_field( (string) $request->get_param( 'business_name' ) ), 0, 180 );
	$owner_name     = mb_substr( sanitize_text_field( (string) $request->get_param( 'owner_name' ) ), 0, 180 );
	$phone          = mb_substr( sanitize_text_field( (string) $request->get_param( 'phone' ) ), 0, 36 );
	$address        = mb_substr( sanitize_textarea_field( (string) $request->get_param( 'address' ) ), 0, 500 );
	$website        = mb_substr( esc_url_raw( (string) $request->get_param( 'website' ), array( 'http', 'https' ) ), 0, 240 );
	$instagram      = mb_substr( sanitize_text_field( (string) $request->get_param( 'instagram' ) ), 0, 110 );
	$eitaa          = mb_substr( sanitize_text_field( (string) $request->get_param( 'eitaa' ) ), 0, 110 );
	$telegram       = mb_substr( sanitize_text_field( (string) $request->get_param( 'telegram' ) ), 0, 110 );
	$delivery_scope = sanitize_key( (string) $request->get_param( 'delivery_scope' ) );
	$description    = mb_substr( sanitize_textarea_field( (string) $request->get_param( 'description' ) ), 0, 2500 );
	$category       = sanitize_title( (string) $request->get_param( 'category' ) );
	$neighborhood   = sanitize_title( (string) $request->get_param( 'neighborhood' ) );
	$place_type     = sanitize_key( (string) $request->get_param( 'place_type' ) );
	$requested_pl   = sanitize_key( (string) $request->get_param( 'requested_plan' ) );
	$raw_lat        = is_numeric( $request->get_param( 'lat' ) ) ? (float) $request->get_param( 'lat' ) : 34.6416;
	$raw_lng        = is_numeric( $request->get_param( 'lng' ) ) ? (float) $request->get_param( 'lng' ) : 50.8789;
	$lat            = ( $raw_lat >= -90.0 && $raw_lat <= 90.0 && 0.0 !== $raw_lat ) ? $raw_lat : 34.6416;
	$lng            = ( $raw_lng >= -180.0 && $raw_lng <= 180.0 && 0.0 !== $raw_lng ) ? $raw_lng : 50.8789;

	if ( '' === $business_name || '' === $phone || '' === $owner_name ) {
		return new WP_REST_Response( array( 'error' => 'لطفاً نام کسب‌وکار، نام مالک و شماره تماس را تکمیل کنید.' ), 400 );
	}

	if ( ! in_array( $place_type, array( 'landmark', 'business', 'online_business', 'service' ), true ) ) {
		$place_type = 'business';
	}

	if ( ! in_array( $delivery_scope, array( 'qom_only', 'qom_and_iran', 'digital_service' ), true ) ) {
		$delivery_scope = 'online_business' === $place_type ? 'qom_only' : '';
	}

	if ( 'online_business' === $place_type ) {
		if ( '' === $website && '' === $instagram && '' === $eitaa && '' === $telegram ) {
			return new WP_REST_Response( array( 'error' => 'برای ثبت کسب‌وکار آنلاین قم، وارد کردن حداقل یکی از کانال‌های آنلاین (وب‌سایت، اینستاگرام، ایتا یا تلگرام) الزامی است.' ), 400 );
		}
		$has_physical_address = ! empty( $request->get_param( 'has_physical_address' ) ) && '' !== $address;
		if ( ! $has_physical_address ) {
			$lat = null;
			$lng = null;
		}
	} elseif ( '' === $address ) {
		return new WP_REST_Response( array( 'error' => 'لطفاً نشانی دقیق مکان را در شهر قم وارد کنید.' ), 400 );
	}

	if ( in_array( $requested_pl, array( 'featured', 'vip' ), true ) ) {
		$plan_note   = 'پکیج درخواستی: ' . kojaqom_label( 'plan', $requested_pl );
		$description = '' !== $description ? $plan_note . "\n" . $description : $plan_note;
	}

	$priority_score = 'vip' === $requested_pl ? 90 : ( 'featured' === $requested_pl ? 80 : 70 );

	global $wpdb;
	$t = kojaqom_get_tables();

	$lead_data = array(
		'business_name'     => $business_name,
		'place_type'        => $place_type,
		'category_slug'     => $category,
		'neighborhood_slug' => $neighborhood,
		'phone'             => $phone,
		'owner_name'        => $owner_name,
		'address'           => $address,
		'website'           => $website,
		'instagram'         => $instagram,
		'eitaa'             => $eitaa,
		'telegram'          => $telegram,
		'delivery_scope'    => $delivery_scope,
		'description'       => $description,
		'status'            => 'pending',
		'crm_stage'         => 'new_lead',
		'source'            => in_array( $requested_pl, array( 'featured', 'vip' ), true ) ? 'ads_' . $requested_pl : ( 'online_business' === $place_type ? 'online_business_form' : 'website_form' ),
		'priority_score'    => $priority_score,
		'created_at'        => current_time( 'mysql' ),
		'updated_at'        => current_time( 'mysql' ),
	);
	$lead_formats = array( '%s', '%s', '%s', '%s', '%s', '%s', '%s', '%s', '%s', '%s', '%s', '%s', '%s', '%s', '%s', '%s', '%d', '%s', '%s' );
	if ( null !== $lat && null !== $lng ) {
		$lead_data['lat'] = $lat;
		$lead_data['lng'] = $lng;
		$lead_formats[]   = '%f';
		$lead_formats[]   = '%f';
	}

	$inserted = $wpdb->insert( $t['leads'], $lead_data, $lead_formats );

	if ( ! $inserted ) {
		return new WP_REST_Response( array( 'error' => 'خطا در ثبت اطلاعات. لطفاً مجدداً تلاش کنید.' ), 500 );
	}

	$lead_id = (int) $wpdb->insert_id;

	kojaqom_crm_dispatch_webhook(
		'lead.created',
		array(
			'lead_id'       => $lead_id,
			'business_name' => $business_name,
			'phone'         => $phone,
		)
	);
	if ( function_exists( 'kojaqom_notify_new_submission' ) ) {
		kojaqom_notify_new_submission( $lead_id, $business_name, $owner_name, $phone );
	}

	return new WP_REST_Response(
		array(
			'ok'      => true,
			'lead_id' => $lead_id,
			'message' => 'درخواست ثبت مکان شما با موفقیت در صف بررسی کارشناسان کجاقم ثبت شد.',
		),
		201
	);
}

/**
 * POST /kojaqom/v1/reports
 */
function kojaqom_rest_create_report( WP_REST_Request $request ): WP_REST_Response {
	if ( ! kojaqom_check_honeypot( $request ) ) {
		return new WP_REST_Response( array( 'ok' => true, 'message' => 'گزارش ثبت شد.' ), 201 );
	}
	if ( ! kojaqom_check_rate_limit( 'report', 10, 600 ) ) {
		return new WP_REST_Response( array( 'error' => 'درخواست‌های شما بیش از حد مجاز است.' ), 429 );
	}
	if ( function_exists( 'kojaqom_verify_turnstile_token' ) && ! kojaqom_verify_turnstile_token( (string) $request->get_param( 'cf-turnstile-response' ) ) ) {
		return new WP_REST_Response( array( 'error' => 'تایید امنیتی (ضدربات) نامعتبر است. لطفاً مجدداً تلاش کنید.' ), 400 );
	}

	$place_id = absint( $request->get_param( 'place_id' ) );
	$reason   = mb_substr( sanitize_text_field( (string) $request->get_param( 'reason' ) ), 0, 120 );
	$details  = mb_substr( sanitize_textarea_field( (string) $request->get_param( 'details' ) ), 0, 2000 );
	$reporter = mb_substr( sanitize_text_field( (string) $request->get_param( 'reporter' ) ), 0, 120 ) ?: 'کاربر مهمان';

	if ( $place_id <= 0 || 'kojaqom_place' !== get_post_type( $place_id ) || 'publish' !== get_post_status( $place_id ) ) {
		return new WP_REST_Response( array( 'error' => 'مکان انتخابی معتبر نیست.' ), 400 );
	}
	if ( function_exists( 'kojaqom_is_place_publicly_unavailable' ) && kojaqom_is_place_publicly_unavailable( $place_id ) ) {
		return new WP_REST_Response( array( 'error' => 'صفحه این کسب‌وکار در حال حاضر در دسترس عمومی نیست.' ), 403 );
	}
	if ( '' === $details ) {
		return new WP_REST_Response( array( 'error' => 'لطفاً توضیحات گزارش را وارد کنید.' ), 400 );
	}

	global $wpdb;
	$t = kojaqom_get_tables();

	// Keep guest/public content correction reports isolated in CRM (`owner_id = 0`) so anonymous inputs never leak into the business owner's private ticket inbox.
	$subject = mb_substr( 'گزارش اصلاح اطلاعات: ' . get_the_title( $place_id ) . ( $reason ? ' (' . $reason . ')' : '' ), 0, 185 );

	$wpdb->insert(
		$t['tickets'],
		array(
			'owner_id'   => 0,
			'place_id'   => $place_id,
			'subject'    => $subject,
			'category'   => 'content_edit',
			'priority'   => 'normal',
			'status'     => 'open',
			'created_at' => current_time( 'mysql' ),
			'updated_at' => current_time( 'mysql' ),
		),
		array( '%d', '%d', '%s', '%s', '%s', '%s', '%s', '%s' )
	);

	$ticket_id = (int) $wpdb->insert_id;

	$wpdb->insert(
		$t['ticket_messages'],
		array(
			'ticket_id'   => $ticket_id,
			'sender_role' => 'user',
			'sender_name' => $reporter,
			'body'        => $details,
			'created_at'  => current_time( 'mysql' ),
		),
		array( '%d', '%s', '%s', '%s', '%s' )
	);

	if ( function_exists( 'kojaqom_notify_ticket_event' ) ) {
		kojaqom_notify_ticket_event( $ticket_id, $subject, $details, kojaqom_get_admin_notify_email(), true );
	}

	return new WP_REST_Response(
		array(
			'ok'        => true,
			'ticket_id' => $ticket_id,
			'message'   => 'گزارش شما ثبت شد و توسط تیم محتوای کجاقم بررسی خواهد شد.',
		),
		201
	);
}

/**
 * POST /kojaqom/v1/claims - Claim ownership of an unclaimed published place.
 */
function kojaqom_rest_create_claim_request( WP_REST_Request $request ): WP_REST_Response {
	if ( ! kojaqom_check_honeypot( $request ) ) {
		return new WP_REST_Response( array( 'ok' => true, 'message' => 'درخواست مالکیت ثبت شد.' ), 201 );
	}
	if ( ! kojaqom_check_rate_limit( 'claim', 8, 600 ) ) {
		return new WP_REST_Response( array( 'error' => 'تعداد درخواست‌های شما بیش از حد مجاز است.' ), 429 );
	}
	if ( function_exists( 'kojaqom_verify_turnstile_token' ) && ! kojaqom_verify_turnstile_token( (string) $request->get_param( 'cf-turnstile-response' ) ) ) {
		return new WP_REST_Response( array( 'error' => 'تایید امنیتی (ضدربات) نامعتبر است. لطفاً مجدداً تلاش کنید.' ), 400 );
	}

	$place_id       = absint( $request->get_param( 'place_id' ) );
	$raw_owner_name = (string) ( $request->get_param( 'owner_name' ) ?: $request->get_param( 'claimer_name' ) );
	$raw_notes      = (string) ( $request->get_param( 'notes' ) ?: $request->get_param( 'proof' ) );
	$owner_name     = mb_substr( sanitize_text_field( $raw_owner_name ), 0, 160 );
	$phone          = mb_substr( sanitize_text_field( (string) $request->get_param( 'phone' ) ), 0, 36 );
	$notes          = mb_substr( sanitize_textarea_field( $raw_notes ), 0, 1500 );

	if ( $place_id <= 0 || 'kojaqom_place' !== get_post_type( $place_id ) || 'publish' !== get_post_status( $place_id ) ) {
		return new WP_REST_Response( array( 'error' => 'مکان مورد نظر یافت نشد.' ), 404 );
	}
	if ( function_exists( 'kojaqom_is_place_publicly_unavailable' ) && kojaqom_is_place_publicly_unavailable( $place_id ) ) {
		return new WP_REST_Response( array( 'error' => 'ثبت درخواست مالکیت برای این کسب‌وکار در حال حاضر مجاز نیست.' ), 403 );
	}
	if ( (int) get_post_meta( $place_id, '_kojaqom_owner_id', true ) > 0 ) {
		return new WP_REST_Response( array( 'error' => 'مالکیت این مکان قبلاً تایید و ثبت شده است.' ), 409 );
	}
	if ( '' === $owner_name || '' === $phone ) {
		return new WP_REST_Response( array( 'error' => 'نام کامل و شماره تماس برای احراز مالکیت الزامی است.' ), 400 );
	}

	global $wpdb;
	$t          = kojaqom_get_tables();
	$place_name = get_the_title( $place_id );
	$subject    = mb_substr( 'درخواست ثبت مالکیت: ' . $place_name, 0, 185 );
	$body       = sprintf( "نام متقاضی: %s\nشماره تماس: %s\nتوضیحات احراز مالکیت:\n%s", $owner_name, $phone, $notes );

	$wpdb->insert(
		$t['tickets'],
		array(
			'owner_id'   => 0,
			'place_id'   => $place_id,
			'subject'    => $subject,
			'category'   => 'claim_ownership',
			'priority'   => 'urgent',
			'status'     => 'open',
			'created_at' => current_time( 'mysql' ),
			'updated_at' => current_time( 'mysql' ),
		),
		array( '%d', '%d', '%s', '%s', '%s', '%s', '%s', '%s' )
	);

	$ticket_id = (int) $wpdb->insert_id;

	$wpdb->insert(
		$t['ticket_messages'],
		array(
			'ticket_id'   => $ticket_id,
			'sender_role' => 'owner',
			'sender_name' => $owner_name,
			'body'        => $body,
			'created_at'  => current_time( 'mysql' ),
		),
		array( '%d', '%s', '%s', '%s', '%s' )
	);

	if ( function_exists( 'kojaqom_notify_ticket_event' ) ) {
		kojaqom_notify_ticket_event( $ticket_id, $subject, $body, kojaqom_get_admin_notify_email(), true );
	}

	return new WP_REST_Response(
		array(
			'ok'        => true,
			'ticket_id' => $ticket_id,
			'message'   => 'درخواست ثبت مالکیت شما ثبت شد. کارشناسان کجاقم جهت احراز هویت با شما تماس می‌گیرند.',
		),
		201
	);
}

/**
 * GET /kojaqom/v1/bookmarks - Return saved place IDs for the logged-in user.
 */
function kojaqom_rest_get_user_bookmarks(): WP_REST_Response {
	$uid = get_current_user_id();
	$raw = get_user_meta( $uid, '_kojaqom_bookmarks', true );
	$ids = is_array( $raw ) ? array_values( array_unique( array_filter( array_map( 'absint', $raw ) ) ) ) : array();
	return new WP_REST_Response( array( 'ok' => true, 'ids' => array_slice( $ids, 0, 100 ) ), 200 );
}

/**
 * POST /kojaqom/v1/bookmarks - Persist saved place IDs for the logged-in user.
 */
function kojaqom_rest_save_user_bookmarks( WP_REST_Request $request ): WP_REST_Response {
	$uid  = get_current_user_id();
	if ( ! kojaqom_check_rate_limit( 'bookmarks_' . $uid, 60, 300 ) ) {
		return new WP_REST_Response( array( 'error' => 'تعداد درخواست‌های ذخیره نشانک بیش از حد مجاز است.' ), 429 );
	}
	$list = $request->get_param( 'ids' );
	if ( ! is_array( $list ) ) {
		return new WP_REST_Response( array( 'error' => 'لیست نشان‌شده‌ها نامعتبر است.' ), 400 );
	}
	$clean = array_slice( array_values( array_unique( array_filter( array_map( 'absint', $list ) ) ) ), 0, 100 );
	update_user_meta( $uid, '_kojaqom_bookmarks', $clean );
	return new WP_REST_Response( array( 'ok' => true, 'ids' => $clean ), 200 );
}

/**
 * POST /kojaqom/v1/contact
 */
function kojaqom_rest_create_contact_message( WP_REST_Request $request ): WP_REST_Response {
	if ( ! kojaqom_check_honeypot( $request ) ) {
		return new WP_REST_Response( array( 'ok' => true, 'message' => 'پیام شما ثبت شد.' ), 201 );
	}
	if ( ! kojaqom_check_rate_limit( 'contact', 8, 600 ) ) {
		return new WP_REST_Response( array( 'error' => 'تعداد پیام‌های ارسالی بیش از حد مجاز است.' ), 429 );
	}
	if ( function_exists( 'kojaqom_verify_turnstile_token' ) && ! kojaqom_verify_turnstile_token( (string) $request->get_param( 'cf-turnstile-response' ) ) ) {
		return new WP_REST_Response( array( 'error' => 'تایید امنیتی (ضدربات) نامعتبر است. لطفاً مجدداً تلاش کنید.' ), 400 );
	}

	$name    = mb_substr( sanitize_text_field( (string) $request->get_param( 'name' ) ), 0, 160 );
	$contact = mb_substr( sanitize_text_field( (string) $request->get_param( 'contact_info' ) ), 0, 160 );
	$subject = mb_substr( sanitize_text_field( (string) $request->get_param( 'subject' ) ), 0, 180 );
	$message = mb_substr( sanitize_textarea_field( (string) $request->get_param( 'message' ) ), 0, 2500 );

	if ( '' === $name || '' === $contact || '' === $message ) {
		return new WP_REST_Response( array( 'error' => 'لطفاً نام، راه ارتباطی و متن پیام را کامل کنید.' ), 400 );
	}

	global $wpdb;
	$t = kojaqom_get_tables();
	$wpdb->insert(
		$t['communications'],
		array(
			'comm_type'    => 'message',
			'target_type'  => 'public_contact',
			'target_id'    => 0,
			'target_name'  => $name,
			'contact_info' => $contact,
			'subject'      => $subject ?: 'پیام از فرم تماس با ما',
			'summary'      => $message,
			'agent_name'   => 'فرم وب‌سایت',
			'direction'    => 'inbound',
			'is_read'      => 0,
			'created_at'   => current_time( 'mysql' ),
		),
		array( '%s', '%s', '%d', '%s', '%s', '%s', '%s', '%s', '%s', '%d', '%s' )
	);

	if ( function_exists( 'kojaqom_notify_contact_message' ) ) {
		kojaqom_notify_contact_message( $name, $contact, $subject, $message );
	}

	return new WP_REST_Response(
		array(
			'ok'      => true,
			'message' => 'پیام شما با موفقیت ثبت شد. کارشناسان کجاقم در اولین فرصت با شما تماس می‌گیرند.',
		),
		201
	);
}

/**
 * POST /kojaqom/v1/portal/branches
 */
function kojaqom_rest_portal_add_branch( WP_REST_Request $request ): WP_REST_Response {
	if ( ! kojaqom_check_rate_limit( 'portal_branch_add_' . get_current_user_id(), 20, 3600 ) ) {
		return new WP_REST_Response( array( 'error' => 'تعداد درخواست‌های ثبت شعبه بیش از حد مجاز است.' ), 429 );
	}
	$owner    = kojaqom_get_owner_by_wp_user( get_current_user_id() );
	$is_admin = current_user_can( 'kojaqom_manage_owners' );
	if ( ! $is_admin && ! kojaqom_is_owner_portal_active( $owner ) ) {
		return new WP_REST_Response( array( 'error' => 'دسترسی پنل کسب‌وکار شما فعال نیست. با پشتیبانی تماس بگیرید.' ), 403 );
	}

	$owner_id = $owner ? (int) $owner->id : absint( $request->get_param( 'owner_id' ) );
	if ( $owner_id <= 0 ) {
		return new WP_REST_Response( array( 'error' => 'برای ثبت شعبه ابتدا باید یک پرونده صاحب کسب‌وکار به حساب شما متصل باشد.' ), 400 );
	}

	if ( ! $is_admin && function_exists( 'kojaqom_get_owner_business_mode' ) ) {
		$mode = kojaqom_get_owner_business_mode( $owner_id );
		if ( ! empty( $mode['is_online_only'] ) ) {
			return new WP_REST_Response( array( 'error' => 'حساب کسب‌وکار آنلاین مجاز به ثبت شعبه فیزیکی نیست. در صورت راه‌اندازی شعبه حضوری، از طریق تیکت پشتیبانی اقدام کنید.' ), 403 );
		}
	}

	$place_id = absint( $request->get_param( 'place_id' ) );
	if ( ! $is_admin && $place_id > 0 && ! kojaqom_owner_owns_place( $owner_id, $place_id ) ) {
		return new WP_REST_Response( array( 'error' => 'مکان انتخابی متعلق به حساب شما نیست.' ), 403 );
	}
	if ( ! $is_admin && $place_id > 0 && function_exists( 'kojaqom_is_online_place' ) && kojaqom_is_online_place( $place_id ) ) {
		return new WP_REST_Response( array( 'error' => 'امکان ثبت شعبه فیزیکی برای کسب‌وکار آنلاین وجود ندارد.' ), 403 );
	}

	if ( ! $is_admin && function_exists( 'kojaqom_get_owner_effective_entitlements' ) ) {
		$owner_ent    = kojaqom_get_owner_effective_entitlements( $owner_id, false );
		$max_branches = (int) ( $owner_ent['max_branches'] ?? 1 );
		if ( $max_branches <= 0 ) {
			return new WP_REST_Response( array( 'error' => 'پلن فعلی شما اجازه ثبت شعبه اضافه ندارد. برای ثبت شعب بیشتر پلن خود را ارتقا دهید.' ), 403 );
		}
		global $wpdb;
		$tb_check       = kojaqom_get_tables();
		$curr_branches  = (int) $wpdb->get_var(
			$wpdb->prepare(
				"SELECT COUNT(*) FROM {$tb_check['branches']} WHERE owner_id = %d AND status <> 'rejected'",
				$owner_id
			)
		);
		if ( $curr_branches >= $max_branches ) {
			return new WP_REST_Response(
				array(
					'error' => sprintf(
						'سقف ثبت شعبه در پلن فعلی شما (%s شعبه) تکمیل شده است. برای ثبت شعب بیشتر پلن خود را ارتقا دهید.',
						function_exists( 'kojaqom_fa_digits' ) ? kojaqom_fa_digits( (string) $max_branches ) : (string) $max_branches
					),
				),
				403
			);
		}
	}

	$title   = mb_substr( sanitize_text_field( (string) $request->get_param( 'title' ) ), 0, 180 );
	$manager = mb_substr( sanitize_text_field( (string) $request->get_param( 'manager_name' ) ), 0, 160 );
	$phone   = mb_substr( sanitize_text_field( (string) $request->get_param( 'phone' ) ), 0, 36 );
	$address = mb_substr( sanitize_textarea_field( (string) $request->get_param( 'address' ) ), 0, 500 );
	$hours   = mb_substr( sanitize_text_field( (string) $request->get_param( 'working_hours_label' ) ), 0, 180 );
	$hood    = sanitize_title( (string) $request->get_param( 'neighborhood_slug' ) );

	if ( '' === $title || '' === $address ) {
		return new WP_REST_Response( array( 'error' => 'عنوان شعبه و نشانی الزامی است.' ), 400 );
	}

	$is_primary = ! empty( $request->get_param( 'is_primary' ) ) ? 1 : 0;

	global $wpdb;
	$t = kojaqom_get_tables();
	if ( $is_primary ) {
		$wpdb->update( $t['branches'], array( 'is_primary' => 0 ), array( 'owner_id' => $owner_id ), array( '%d' ), array( '%d' ) );
	}
	$wpdb->insert(
		$t['branches'],
		array(
			'owner_id'            => $owner_id,
			'place_id'            => $place_id ?: null,
			'title'               => $title,
			'manager_name'        => $manager,
			'phone'               => $phone,
			'neighborhood_slug'   => $hood,
			'address'             => $address,
			'working_hours_label' => $hours,
			'is_primary'          => $is_primary,
			'status'              => 'pending_review',
			'created_at'          => current_time( 'mysql' ),
		),
		array( '%d', '%d', '%s', '%s', '%s', '%s', '%s', '%s', '%d', '%s', '%s' )
	);

	return new WP_REST_Response(
		array(
			'ok'        => true,
			'branch_id' => (int) $wpdb->insert_id,
			'message'   => 'شعبه جدید ثبت شد و پس از تایید کارشناس نمایش داده می‌شود.',
		),
		201
	);
}

/**
 * POST /kojaqom/v1/portal/branches/{id}/update
 * Allows verified active owners (or CRM owner managers) to edit an owned branch.
 */
function kojaqom_rest_portal_update_branch( WP_REST_Request $request ): WP_REST_Response {
	global $wpdb;
	$t         = kojaqom_get_tables();
	$branch_id = absint( $request['id'] );
	$branch    = $wpdb->get_row( $wpdb->prepare( "SELECT * FROM {$t['branches']} WHERE id = %d", $branch_id ) );
	if ( ! $branch ) {
		return new WP_REST_Response( array( 'error' => 'شعبه مورد نظر یافت نشد.' ), 404 );
	}

	$owner    = kojaqom_get_owner_by_wp_user( get_current_user_id() );
	$is_admin = current_user_can( 'kojaqom_manage_owners' );
	if ( ! $is_admin && ( ! kojaqom_is_owner_portal_active( $owner ) || (int) $branch->owner_id !== (int) $owner->id ) ) {
		return new WP_REST_Response( array( 'error' => 'شما مجاز به ویرایش این شعبه نیستید.' ), 403 );
	}
	if ( ! $is_admin && $owner && function_exists( 'kojaqom_get_owner_business_mode' ) ) {
		$mode = kojaqom_get_owner_business_mode( (int) $owner->id );
		if ( ! empty( $mode['is_online_only'] ) ) {
			return new WP_REST_Response( array( 'error' => 'ویرایش شعب فیزیکی برای حساب صرفاً آنلاین غیرفعال است.' ), 403 );
		}
	}

	$title   = mb_substr( sanitize_text_field( (string) $request->get_param( 'title' ) ), 0, 180 );
	$manager = mb_substr( sanitize_text_field( (string) $request->get_param( 'manager_name' ) ), 0, 160 );
	$phone   = mb_substr( sanitize_text_field( (string) $request->get_param( 'phone' ) ), 0, 36 );
	$address = mb_substr( sanitize_textarea_field( (string) $request->get_param( 'address' ) ), 0, 500 );
	$hours   = mb_substr( sanitize_text_field( (string) $request->get_param( 'working_hours_label' ) ), 0, 180 );

	if ( '' === $title || '' === $address ) {
		return new WP_REST_Response( array( 'error' => 'عنوان شعبه و نشانی الزامی است.' ), 400 );
	}

	$wpdb->update(
		$t['branches'],
		array(
			'title'               => $title,
			'manager_name'        => $manager,
			'phone'               => $phone,
			'address'             => $address,
			'working_hours_label' => $hours,
		),
		array( 'id' => $branch_id ),
		array( '%s', '%s', '%s', '%s', '%s' ),
		array( '%d' )
	);

	return new WP_REST_Response( array( 'ok' => true, 'message' => 'اطلاعات شعبه با موفقیت ویرایش شد.' ), 200 );
}

/**
 * POST /kojaqom/v1/portal/branches/{id}/delete
 * Allows verified active owners (or CRM owner managers) to delete an owned branch.
 */
function kojaqom_rest_portal_delete_branch( WP_REST_Request $request ): WP_REST_Response {
	if ( ! kojaqom_check_rate_limit( 'portal_branch_del_' . get_current_user_id(), 25, 3600 ) ) {
		return new WP_REST_Response( array( 'error' => 'تعداد درخواست‌های حذف شعبه بیش از حد مجاز است.' ), 429 );
	}
	global $wpdb;
	$t         = kojaqom_get_tables();
	$branch_id = absint( $request['id'] );
	$branch    = $wpdb->get_row( $wpdb->prepare( "SELECT * FROM {$t['branches']} WHERE id = %d", $branch_id ) );
	if ( ! $branch ) {
		return new WP_REST_Response( array( 'error' => 'شعبه مورد نظر یافت نشد.' ), 404 );
	}

	$owner    = kojaqom_get_owner_by_wp_user( get_current_user_id() );
	$is_admin = current_user_can( 'kojaqom_manage_owners' );
	if ( ! $is_admin && ( ! kojaqom_is_owner_portal_active( $owner ) || (int) $branch->owner_id !== (int) $owner->id ) ) {
		return new WP_REST_Response( array( 'error' => 'شما مجاز به حذف این شعبه نیستید.' ), 403 );
	}

	$wpdb->delete( $t['branches'], array( 'id' => $branch_id ), array( '%d' ) );

	return new WP_REST_Response( array( 'ok' => true, 'message' => 'شعبه با موفقیت حذف شد.' ), 200 );
}

/**
 * POST /kojaqom/v1/portal/tickets
 */
function kojaqom_rest_portal_create_ticket( WP_REST_Request $request ): WP_REST_Response {
	if ( ! kojaqom_check_rate_limit( 'portal_ticket_' . get_current_user_id(), 12, 900 ) ) {
		return new WP_REST_Response( array( 'error' => 'تعداد تیکت‌های ارسالی در ۱۵ دقیقه گذشته به سقف مجاز رسیده است.' ), 429 );
	}
	$owner    = kojaqom_get_owner_by_wp_user( get_current_user_id() );
	$is_admin = current_user_can( 'kojaqom_manage_tickets' );
	$can_tk   = function_exists( 'kojaqom_can_owner_use_tickets' ) ? kojaqom_can_owner_use_tickets( $owner ) : kojaqom_is_owner_portal_active( $owner );
	if ( ! $is_admin && ! $can_tk ) {
		return new WP_REST_Response( array( 'error' => 'دسترسی پنل کسب‌وکار شما فعال نیست. با پشتیبانی تماس بگیرید.' ), 403 );
	}
	$is_blocked_owner = ! $is_admin && function_exists( 'kojaqom_is_owner_blocked' ) && kojaqom_is_owner_blocked( $owner );

	$owner_id = $owner ? (int) $owner->id : absint( $request->get_param( 'owner_id' ) );
	if ( $owner_id <= 0 ) {
		return new WP_REST_Response( array( 'error' => 'برای ثبت تیکت از پرتال ابتدا پرونده صاحب کسب‌وکار باید متصل باشد.' ), 400 );
	}

	$place_id = absint( $request->get_param( 'place_id' ) );
	$subject  = mb_substr( sanitize_text_field( (string) $request->get_param( 'subject' ) ), 0, 180 );
	$category = sanitize_key( (string) $request->get_param( 'category' ) );
	$priority = sanitize_key( (string) $request->get_param( 'priority' ) );
	$body     = mb_substr( sanitize_textarea_field( (string) $request->get_param( 'body' ) ), 0, 3000 );

	if ( ! $is_admin && $place_id > 0 && ! kojaqom_owner_owns_place( $owner_id, $place_id ) ) {
		return new WP_REST_Response( array( 'error' => 'این مکان متعلق به حساب شما نیست.' ), 403 );
	}

	if ( '' === $subject || '' === $body ) {
		return new WP_REST_Response( array( 'error' => 'موضوع و متن تیکت الزامی است.' ), 400 );
	}

	if ( $is_blocked_owner ) {
		if ( ! in_array( $category, array( 'unblock_appeal', 'technical', 'billing' ), true ) ) {
			$category = 'unblock_appeal';
		}
	} elseif ( ! in_array( $category, array( 'content_edit', 'blog_link_request', 'unblock_appeal', 'billing', 'technical', 'event_request' ), true ) ) {
		$category = 'content_edit';
	}
	if ( 'blog_link_request' === $category ) {
		$raw_urls    = (string) $request->get_param( 'blog_urls' );
		$lines       = preg_split( '/[\r\n]+/', $raw_urls );
		$valid_links = array();
		foreach ( (array) $lines as $line ) {
			$u = esc_url_raw( trim( (string) $line ), array( 'http', 'https' ) );
			if ( '' !== $u && ! in_array( $u, $valid_links, true ) ) {
				$valid_links[] = $u;
			}
			if ( count( $valid_links ) >= 20 ) {
				break;
			}
		}
		if ( ! empty( $valid_links ) ) {
			$body .= "\n\nپیوند صفحات وبلاگ / مجله درخواستی برای اتصال:\n" . implode( "\n", $valid_links );
		} elseif ( 0 === preg_match( '#https?://#i', $body ) ) {
			return new WP_REST_Response( array( 'error' => 'برای درخواست اتصال مطالب وبلاگ، لطفاً حداقل یک پیوند معتبر صفحه وبلاگ وارد کنید.' ), 400 );
		}
	}
	if ( ! in_array( $priority, array( 'normal', 'urgent' ), true ) ) {
		$priority = 'normal';
	}
	if ( ! $is_admin && 'urgent' === $priority && function_exists( 'kojaqom_get_owner_effective_entitlements' ) ) {
		$tk_ent = kojaqom_get_owner_effective_entitlements( $owner_id );
		if ( empty( $tk_ent['can_urgent_ticket'] ) ) {
			$priority = 'normal';
		}
	}

	global $wpdb;
	$t = kojaqom_get_tables();
	$wpdb->insert(
		$t['tickets'],
		array(
			'owner_id'   => $owner_id,
			'place_id'   => $place_id ?: null,
			'subject'    => $subject,
			'category'   => $category,
			'priority'   => $priority,
			'status'     => 'open',
			'created_at' => current_time( 'mysql' ),
			'updated_at' => current_time( 'mysql' ),
		),
		array( '%d', '%d', '%s', '%s', '%s', '%s', '%s', '%s' )
	);

	$ticket_id = (int) $wpdb->insert_id;
	$user      = wp_get_current_user();

	$wpdb->insert(
		$t['ticket_messages'],
		array(
			'ticket_id'   => $ticket_id,
			'sender_role' => 'owner',
			'sender_name' => $owner ? $owner->name : $user->display_name,
			'body'        => $body,
			'created_at'  => current_time( 'mysql' ),
		),
		array( '%d', '%s', '%s', '%s', '%s' )
	);

	if ( function_exists( 'kojaqom_notify_ticket_event' ) ) {
		kojaqom_notify_ticket_event( $ticket_id, $subject, $body, kojaqom_get_admin_notify_email(), true );
	}

	return new WP_REST_Response(
		array(
			'ok'        => true,
			'ticket_id' => $ticket_id,
			'message'   => 'تیکت پشتیبانی با موفقیت ثبت شد.',
		),
		201
	);
}

/**
 * POST /kojaqom/v1/portal/tickets/{id}/reply
 */
function kojaqom_rest_portal_reply_ticket( WP_REST_Request $request ): WP_REST_Response {
	if ( ! kojaqom_check_rate_limit( 'portal_tk_reply_' . get_current_user_id(), 20, 600 ) ) {
		return new WP_REST_Response( array( 'error' => 'تعداد پاسخ‌های ارسالی بیش از حد مجاز است.' ), 429 );
	}
	global $wpdb;
	$t         = kojaqom_get_tables();
	$ticket_id = absint( $request['id'] );
	$body      = mb_substr( sanitize_textarea_field( (string) $request->get_param( 'body' ) ), 0, 3000 );

	if ( '' === $body ) {
		return new WP_REST_Response( array( 'error' => 'متن پاسخ الزامی است.' ), 400 );
	}

	$ticket = $wpdb->get_row( $wpdb->prepare( "SELECT * FROM {$t['tickets']} WHERE id = %d", $ticket_id ) );
	if ( ! $ticket ) {
		return new WP_REST_Response( array( 'error' => 'تیکت یافت نشد.' ), 404 );
	}

	$owner    = kojaqom_get_owner_by_wp_user( get_current_user_id() );
	$is_admin = current_user_can( 'kojaqom_manage_tickets' );
	$can_tk   = function_exists( 'kojaqom_can_owner_use_tickets' ) ? kojaqom_can_owner_use_tickets( $owner ) : kojaqom_is_owner_portal_active( $owner );

	if ( ! $is_admin && ( ! $can_tk || (int) $ticket->owner_id !== (int) $owner->id ) ) {
		return new WP_REST_Response( array( 'error' => 'دسترسی به این تیکت مجاز نیست.' ), 403 );
	}

	if ( ! $is_admin && 'closed' === (string) $ticket->status ) {
		return new WP_REST_Response( array( 'error' => 'این تیکت بسته شده است و امکان ارسال پاسخ جدید در آن وجود ندارد.' ), 403 );
	}

	$wpdb->insert(
		$t['ticket_messages'],
		array(
			'ticket_id'   => $ticket_id,
			'sender_role' => $is_admin ? 'admin' : 'owner',
			'sender_name' => $is_admin ? wp_get_current_user()->display_name : $owner->name,
			'body'        => $body,
			'created_at'  => current_time( 'mysql' ),
		),
		array( '%d', '%s', '%s', '%s', '%s' )
	);

	$wpdb->update(
		$t['tickets'],
		array(
			'status'     => $is_admin ? 'answered' : 'open',
			'updated_at' => current_time( 'mysql' ),
		),
		array( 'id' => $ticket_id ),
		array( '%s', '%s' ),
		array( '%d' )
	);

	if ( function_exists( 'kojaqom_notify_ticket_event' ) ) {
		if ( ! $is_admin ) {
			kojaqom_notify_ticket_event( $ticket_id, (string) $ticket->subject, $body, kojaqom_get_admin_notify_email(), true );
		} else {
			$tk_owner = $wpdb->get_row( $wpdb->prepare( "SELECT * FROM {$t['owners']} WHERE id = %d", (int) $ticket->owner_id ) );
			if ( $tk_owner && ( ! empty( $tk_owner->email ) || ! empty( $tk_owner->phone ) ) ) {
				kojaqom_notify_ticket_event( $ticket_id, (string) $ticket->subject, $body, (string) ( $tk_owner->email ?? '' ), false, (string) ( $tk_owner->phone ?? '' ) );
			}
		}
	}

	return new WP_REST_Response( array( 'ok' => true, 'message' => 'پاسخ ثبت شد.' ), 200 );
}

/**
 * POST /kojaqom/v1/user/tickets
 * Logged-in regular users submit business violation reports or general user support tickets.
 * Strictly sets `owner_id = 0` so accused business owners NEVER see citizen violation reports.
 */
function kojaqom_rest_user_create_ticket( WP_REST_Request $request ): WP_REST_Response {
	if ( ! is_user_logged_in() ) {
		return new WP_REST_Response( array( 'error' => 'برای ثبت تیکت و گزارش تخلف، ابتدا وارد حساب کاربری خود شوید.' ), 401 );
	}
	if ( ! kojaqom_check_honeypot( $request ) ) {
		return new WP_REST_Response( array( 'ok' => true, 'message' => 'تیکت شما با موفقیت ثبت شد.' ), 201 );
	}
	$uid = (int) get_current_user_id();
	if ( ! kojaqom_check_rate_limit( 'user_ticket_' . $uid, 6, 900 ) ) {
		return new WP_REST_Response( array( 'error' => 'تعداد تیکت‌های ارسالی شما در ۱۵ دقیقه گذشته به سقف مجاز رسیده است. لطفاً کمی بعد تلاش کنید.' ), 429 );
	}
	if ( function_exists( 'kojaqom_verify_turnstile_token' ) && ! kojaqom_verify_turnstile_token( (string) $request->get_param( 'cf-turnstile-response' ) ) ) {
		return new WP_REST_Response( array( 'error' => 'تایید امنیتی (ضدربات) نامعتبر است. لطفاً مجدداً تلاش کنید.' ), 400 );
	}

	$place_id       = absint( $request->get_param( 'place_id' ) );
	$category       = sanitize_key( (string) $request->get_param( 'category' ) );
	$violation_key  = sanitize_key( (string) $request->get_param( 'violation_reason' ) );
	$subject        = mb_substr( sanitize_text_field( (string) $request->get_param( 'subject' ) ), 0, 180 );
	$body           = mb_substr( sanitize_textarea_field( (string) $request->get_param( 'body' ) ), 0, 3000 );
	$contact_phone  = mb_substr( sanitize_text_field( (string) $request->get_param( 'contact_phone' ) ), 0, 32 );

	if ( ! in_array( $category, array( 'violation_report', 'user_support' ), true ) ) {
		$category = $place_id > 0 ? 'violation_report' : 'user_support';
	}

	$place_title = '';
	if ( 'violation_report' === $category ) {
		if ( $place_id <= 0 || 'kojaqom_place' !== get_post_type( $place_id ) || 'publish' !== get_post_status( $place_id ) ) {
			return new WP_REST_Response( array( 'error' => 'کسب‌وکار انتخاب‌شده برای گزارش تخلف معتبر نیست.' ), 400 );
		}
		if ( function_exists( 'kojaqom_is_place_publicly_unavailable' ) && kojaqom_is_place_publicly_unavailable( $place_id ) ) {
			return new WP_REST_Response( array( 'error' => 'صفحه نمایشی این کسب‌وکار در حال حاضر مسدود یا مخفی شده است.' ), 400 );
		}
		$place_title = get_the_title( $place_id );
		$reasons     = function_exists( 'kojaqom_get_violation_report_reasons' ) ? kojaqom_get_violation_report_reasons() : array();
		$reason_lbl  = isset( $reasons[ $violation_key ] ) ? $reasons[ $violation_key ] : ( $reasons['other_violation'] ?? 'گزارش تخلف' );
		if ( '' === $subject ) {
			$subject = mb_substr( 'گزارش تخلف کسب‌وکار: ' . $place_title, 0, 180 );
		} elseif ( false === mb_strpos( $subject, $place_title ) ) {
			$subject = mb_substr( 'گزارش تخلف (' . $place_title . '): ' . $subject, 0, 180 );
		}
		$meta_header  = 'کسب‌وکار گزارش‌شده: ' . $place_title . ' (شناسه #' . $place_id . ")\n";
		$meta_header .= 'نوع تخلف: ' . $reason_lbl . "\n";
		if ( '' !== $contact_phone ) {
			$meta_header .= 'شماره تماس گزارش‌دهنده: ' . $contact_phone . "\n";
		}
		$full_body = $meta_header . "\nشرح گزارش:\n" . $body;
		$priority  = 'urgent';
	} else {
		$place_id  = 0;
		$full_body = '' !== $contact_phone ? ( 'شماره تماس: ' . $contact_phone . "\n\n" . $body ) : $body;
		$priority  = 'normal';
	}

	if ( '' === $subject || '' === $body ) {
		return new WP_REST_Response( array( 'error' => 'لطفاً موضوع و شرح کامل گزارش یا تیکت را وارد کنید.' ), 400 );
	}
	if ( mb_strlen( $body ) < 10 ) {
		return new WP_REST_Response( array( 'error' => 'لطفاً توضیحات را با جزئیات بیشتری (حداقل ۱۰ کاراکتر) بنویسید تا قابل بررسی باشد.' ), 400 );
	}

	global $wpdb;
	$t    = kojaqom_get_tables();
	$user = wp_get_current_user();

	$wpdb->insert(
		$t['tickets'],
		array(
			'owner_id'         => 0,
			'reporter_user_id' => $uid,
			'place_id'         => $place_id > 0 ? $place_id : null,
			'subject'          => $subject,
			'category'         => $category,
			'priority'         => $priority,
			'status'           => 'open',
			'assigned_to'      => 'violation_report' === $category ? 'واحد رسیدگی به تخلفات' : 'پشتیبانی کاربران',
			'created_at'       => current_time( 'mysql' ),
			'updated_at'       => current_time( 'mysql' ),
		),
		array( '%d', '%d', '%d', '%s', '%s', '%s', '%s', '%s', '%s', '%s' )
	);

	$ticket_id = (int) $wpdb->insert_id;
	$wpdb->insert(
		$t['ticket_messages'],
		array(
			'ticket_id'   => $ticket_id,
			'sender_role' => 'user',
			'sender_name' => $user instanceof WP_User && '' !== $user->display_name ? $user->display_name : 'کاربر کجاقم',
			'body'        => $full_body,
			'created_at'  => current_time( 'mysql' ),
		),
		array( '%d', '%s', '%s', '%s', '%s' )
	);

	if ( function_exists( 'kojaqom_notify_ticket_event' ) ) {
		kojaqom_notify_ticket_event( $ticket_id, $subject, $full_body, kojaqom_get_admin_notify_email(), true );
	}

	if ( 'violation_report' === $category && function_exists( 'kojaqom_log_system_event' ) ) {
		kojaqom_log_system_event(
			array(
				'log_type'  => 'audit',
				'event_key' => 'user.violation_report',
				'status'    => 'info',
				'actor_id'  => $uid,
				'ref_id'    => (string) $ticket_id,
				'summary'   => sprintf( 'ثبت گزارش تخلف کاربر #%d برای کسب‌وکار «%s» (تیکت #%d).', $uid, $place_title, $ticket_id ),
			)
		);
	}

	return new WP_REST_Response(
		array(
			'ok'        => true,
			'ticket_id' => $ticket_id,
			'message'   => 'violation_report' === $category
				? 'گزارش تخلف شما با شماره تیکت #' . $ticket_id . ' با موفقیت ثبت شد و به‌صورت محرمانه توسط تیم نظارت بررسی خواهد شد.'
				: 'تیکت پشتیبانی شما با شماره #' . $ticket_id . ' با موفقیت ثبت شد.',
		),
		201
	);
}

/**
 * POST /kojaqom/v1/user/tickets/{id}/reply
 * Logged-in regular user replies strictly to their own ticket (`reporter_user_id = current_user_id` and `owner_id = 0`).
 */
function kojaqom_rest_user_reply_ticket( WP_REST_Request $request ): WP_REST_Response {
	if ( ! is_user_logged_in() ) {
		return new WP_REST_Response( array( 'error' => 'برای ارسال پاسخ ابتدا وارد حساب کاربری خود شوید.' ), 401 );
	}
	$uid = (int) get_current_user_id();
	if ( ! kojaqom_check_rate_limit( 'user_tk_reply_' . $uid, 12, 600 ) ) {
		return new WP_REST_Response( array( 'error' => 'تعداد پاسخ‌های ارسالی بیش از حد مجاز است. کمی بعد تلاش کنید.' ), 429 );
	}

	global $wpdb;
	$t         = kojaqom_get_tables();
	$ticket_id = absint( $request['id'] );
	$body      = mb_substr( sanitize_textarea_field( (string) $request->get_param( 'body' ) ), 0, 3000 );

	if ( '' === $body ) {
		return new WP_REST_Response( array( 'error' => 'متن پاسخ الزامی است.' ), 400 );
	}

	$ticket = $wpdb->get_row( $wpdb->prepare( "SELECT * FROM {$t['tickets']} WHERE id = %d", $ticket_id ) );
	if ( ! $ticket ) {
		return new WP_REST_Response( array( 'error' => 'تیکت یافت نشد.' ), 404 );
	}

	if ( (int) ( $ticket->reporter_user_id ?? 0 ) !== $uid || 0 !== (int) ( $ticket->owner_id ?? 0 ) ) {
		return new WP_REST_Response( array( 'error' => 'دسترسی به این تیکت مجاز نیست.' ), 403 );
	}

	if ( 'closed' === (string) $ticket->status ) {
		return new WP_REST_Response( array( 'error' => 'این تیکت بسته شده است و امکان ارسال پاسخ جدید در آن وجود ندارد.' ), 403 );
	}

	$user = wp_get_current_user();
	$wpdb->insert(
		$t['ticket_messages'],
		array(
			'ticket_id'   => $ticket_id,
			'sender_role' => 'user',
			'sender_name' => $user instanceof WP_User && '' !== $user->display_name ? $user->display_name : 'کاربر کجاقم',
			'body'        => $body,
			'created_at'  => current_time( 'mysql' ),
		),
		array( '%d', '%s', '%s', '%s', '%s' )
	);

	$wpdb->update(
		$t['tickets'],
		array(
			'status'     => 'open',
			'updated_at' => current_time( 'mysql' ),
		),
		array( 'id' => $ticket_id ),
		array( '%s', '%s' ),
		array( '%d' )
	);

	if ( function_exists( 'kojaqom_notify_ticket_event' ) ) {
		kojaqom_notify_ticket_event( $ticket_id, (string) $ticket->subject, $body, kojaqom_get_admin_notify_email(), true );
	}

	return new WP_REST_Response( array( 'ok' => true, 'message' => 'پاسخ شما در تیکت ثبت شد.' ), 200 );
}

/**
 * POST /kojaqom/v1/portal/reviews/{id}/reply
 */
function kojaqom_rest_portal_reply_review( WP_REST_Request $request ): WP_REST_Response {
	if ( ! kojaqom_check_rate_limit( 'portal_rev_reply_' . get_current_user_id(), 25, 3600 ) ) {
		return new WP_REST_Response( array( 'error' => 'تعداد پاسخ‌های ثبت‌شده به دیدگاه‌ها بیش از حد مجاز است.' ), 429 );
	}
	$comment_id = absint( $request['id'] );
	$reply_text = mb_substr( sanitize_textarea_field( (string) $request->get_param( 'reply' ) ), 0, 2000 );
	$comment    = get_comment( $comment_id );

	if ( ! $comment ) {
		return new WP_REST_Response( array( 'error' => 'دیدگاه یافت نشد.' ), 404 );
	}

	$place_id = (int) $comment->comment_post_ID;
	if ( 'kojaqom_place' !== get_post_type( $place_id ) ) {
		return new WP_REST_Response( array( 'error' => 'این دیدگاه متعلق به یک مکان نیست.' ), 400 );
	}

	$owner    = kojaqom_get_owner_by_wp_user( get_current_user_id() );
	$is_admin = current_user_can( 'moderate_comments' ) || current_user_can( 'kojaqom_manage_tickets' );

	if ( ! $is_admin && ( ! kojaqom_is_owner_portal_active( $owner ) || ! kojaqom_owner_owns_place( (int) $owner->id, $place_id ) ) ) {
		return new WP_REST_Response( array( 'error' => 'فقط مالک فعال این مکان مجاز به ثبت پاسخ است.' ), 403 );
	}

	if ( ! $is_admin && function_exists( 'kojaqom_get_place_plan_entitlements' ) ) {
		$rev_ent = kojaqom_get_place_plan_entitlements( $place_id );
		if ( empty( $rev_ent['can_reply_reviews'] ) ) {
			return new WP_REST_Response( array( 'error' => 'امکان ثبت پاسخ رسمی به دیدگاه‌ها در پلن فعلی غیرفعال است. لطفاً پلن خود را ارتقا دهید.' ), 403 );
		}
	}

	$author_label = $owner ? ( $owner->brand_name ?: $owner->name ) : wp_get_current_user()->display_name;
	$ok           = kojaqom_save_owner_reply( $comment_id, $reply_text, $author_label, $is_admin ? 'admin' : 'owner' );

	if ( ! $ok ) {
		return new WP_REST_Response( array( 'error' => 'متن پاسخ نمی‌تواند خالی باشد.' ), 400 );
	}

	return new WP_REST_Response(
		array(
			'ok'      => true,
			'message' => 'پاسخ رسمی مالک کسب‌وکار ذخیره شد.',
		),
		200
	);
}

/**
 * POST /kojaqom/v1/portal/checkout
 */
function kojaqom_rest_portal_checkout( WP_REST_Request $request ): WP_REST_Response {
	if ( ! kojaqom_check_rate_limit( 'checkout_' . get_current_user_id(), 10, 600 ) ) {
		return new WP_REST_Response( array( 'error' => 'تعداد درخواست‌های پرداخت بیش از حد مجاز است. لطفاً چند دقیقه دیگر تلاش کنید.' ), 429 );
	}

	$owner = kojaqom_get_owner_by_wp_user( get_current_user_id() );
	if ( ! kojaqom_is_owner_portal_active( $owner ) ) {
		return new WP_REST_Response( array( 'error' => 'حساب کسب‌وکار فعال یافت نشد.' ), 403 );
	}

	$place_id  = absint( $request->get_param( 'place_id' ) );
	$plan_type = sanitize_key( (string) $request->get_param( 'plan_type' ) );
	$gateway   = sanitize_key( (string) $request->get_param( 'gateway' ) );
	if ( ! in_array( $plan_type, array( 'featured', 'vip' ), true ) ) {
		return new WP_REST_Response( array( 'error' => 'پکیج انتخابی نامعتبر است.' ), 400 );
	}
	if ( '' !== $gateway && ! in_array( $gateway, array( 'zarinpal', 'zibal' ), true ) ) {
		$gateway = '';
	}

	if ( $place_id <= 0 || 'kojaqom_place' !== get_post_type( $place_id ) ) {
		return new WP_REST_Response( array( 'error' => 'برای خرید پکیج تبلیغاتی باید ابتدا یک مکان متصل به حساب خود انتخاب کنید.' ), 400 );
	}

	if ( ! kojaqom_owner_owns_place( (int) $owner->id, $place_id ) ) {
		return new WP_REST_Response( array( 'error' => 'مکان انتخابی متعلق به شما نیست.' ), 403 );
	}

	// Idempotency-Key header support: safely returns the exact same checkout URL on accidental client/proxy retries.
	$raw_idem = method_exists( $request, 'get_header' ) ? trim( (string) $request->get_header( 'idempotency-key' ) ) : '';
	if ( '' === $raw_idem ) {
		$raw_idem = trim( (string) $request->get_param( 'idempotency_key' ) );
	}
	$idem_clean = preg_replace( '/[^A-Za-z0-9_\-]/', '', $raw_idem );
	$idem_tkey  = '' !== $idem_clean ? 'kq_idem_' . md5( get_current_user_id() . '|' . $place_id . '|' . $plan_type . '|' . $idem_clean ) : '';
	if ( '' !== $idem_tkey ) {
		$cached = get_transient( $idem_tkey );
		if ( is_array( $cached ) && ! empty( $cached['ok'] ) && ! empty( $cached['payment_url'] ) ) {
			return new WP_REST_Response( $cached, 200 );
		}
	}

	$result = kojaqom_initiate_plan_payment( (int) $owner->id, $place_id, $plan_type, $gateway );
	if ( '' !== $idem_tkey && ! empty( $result['ok'] ) && ! empty( $result['payment_url'] ) ) {
		set_transient( $idem_tkey, $result, 120 );
	}
	$status = ! empty( $result['ok'] ) ? 200 : ( in_array( (string) ( $result['code'] ?? '' ), array( 'plan_already_active', 'active_higher_plan', 'recent_paid_duplicate', 'pending_checkout_exists', 'checkout_in_progress' ), true ) ? 409 : 400 );
	return new WP_REST_Response( $result, $status );
}

/**
 * POST /kojaqom/v1/portal/places/{id}
 * Allows verified active business owners to directly update basic contact/social info of their own place.
 */
function kojaqom_rest_portal_update_place( WP_REST_Request $request ): WP_REST_Response {
	if ( ! kojaqom_check_rate_limit( 'portal_place_upd_' . get_current_user_id(), 30, 3600 ) ) {
		return new WP_REST_Response( array( 'error' => 'تعداد درخواست‌های ویرایش اطلاعات کسب‌وکار بیش از حد مجاز است.' ), 429 );
	}
	$place_id = absint( $request['id'] );
	if ( $place_id <= 0 || 'kojaqom_place' !== get_post_type( $place_id ) ) {
		return new WP_REST_Response( array( 'error' => 'مکان یافت نشد.' ), 404 );
	}

	$owner    = kojaqom_get_owner_by_wp_user( get_current_user_id() );
	$is_admin = current_user_can( 'edit_post', $place_id ) || current_user_can( 'kojaqom_manage_owners' );
	if ( ! $is_admin && ( ! kojaqom_is_owner_portal_active( $owner ) || ! kojaqom_owner_owns_place( (int) $owner->id, $place_id ) ) ) {
		return new WP_REST_Response( array( 'error' => 'شما مجاز به ویرایش این مکان نیستید.' ), 403 );
	}

	$phone                = mb_substr( sanitize_text_field( (string) $request->get_param( 'phone' ) ), 0, 36 );
	$address              = mb_substr( sanitize_textarea_field( (string) $request->get_param( 'address' ) ), 0, 500 );
	$website              = esc_url_raw( (string) $request->get_param( 'website' ), array( 'http', 'https' ) );
	$instagram            = mb_substr( sanitize_text_field( (string) $request->get_param( 'instagram' ) ), 0, 100 );
	$eitaa                = mb_substr( sanitize_text_field( (string) $request->get_param( 'eitaa' ) ), 0, 100 );
	$telegram             = mb_substr( sanitize_text_field( (string) $request->get_param( 'telegram' ) ), 0, 100 );
	$whatsapp             = mb_substr( sanitize_text_field( (string) $request->get_param( 'whatsapp' ) ), 0, 40 );
	$excerpt              = mb_substr( sanitize_textarea_field( (string) $request->get_param( 'excerpt' ) ), 0, 500 );
	$delivery_scope       = $request->get_param( 'delivery_scope' );
	$neighborhood_param   = $request->get_param( 'neighborhood' );
	$has_phys_param       = $request->get_param( 'has_physical_address' );
	$is_online_place_curr = function_exists( 'kojaqom_is_online_place' ) && kojaqom_is_online_place( $place_id );

	update_post_meta( $place_id, '_kojaqom_phone', $phone );
	update_post_meta( $place_id, '_kojaqom_address', $address );
	update_post_meta( $place_id, '_kojaqom_website', $website );
	update_post_meta( $place_id, '_kojaqom_instagram', $instagram );
	update_post_meta( $place_id, '_kojaqom_eitaa', $eitaa );
	update_post_meta( $place_id, '_kojaqom_telegram', $telegram );
	update_post_meta( $place_id, '_kojaqom_whatsapp', $whatsapp );
	if ( null !== $delivery_scope ) {
		$clean_scope = sanitize_key( (string) $delivery_scope );
		if ( in_array( $clean_scope, array( '', 'qom_only', 'qom_and_iran', 'digital_service' ), true ) ) {
			update_post_meta( $place_id, '_kojaqom_delivery_scope', $clean_scope );
		}
	}
	if ( null !== $neighborhood_param ) {
		$hood_slug = sanitize_title( (string) $neighborhood_param );
		if ( '' !== $hood_slug && term_exists( $hood_slug, 'place_neighborhood' ) ) {
			wp_set_object_terms( $place_id, array( $hood_slug ), 'place_neighborhood' );
		} elseif ( '' === $hood_slug && $is_online_place_curr ) {
			wp_set_object_terms( $place_id, array(), 'place_neighborhood' );
		}
	}
	if ( $is_online_place_curr && null !== $has_phys_param ) {
		$enable_map = ( '1' === (string) $has_phys_param || true === $has_phys_param ) && '' !== $address;
		update_post_meta( $place_id, '_kojaqom_has_physical_address', $enable_map ? '1' : '0' );
		if ( $enable_map ) {
			$raw_lat = is_numeric( $request->get_param( 'lat' ) ) ? (float) $request->get_param( 'lat' ) : 0.0;
			$raw_lng = is_numeric( $request->get_param( 'lng' ) ) ? (float) $request->get_param( 'lng' ) : 0.0;
			if ( $raw_lat >= -90.0 && $raw_lat <= 90.0 && 0.0 !== $raw_lat && $raw_lng >= -180.0 && $raw_lng <= 180.0 && 0.0 !== $raw_lng ) {
				update_post_meta( $place_id, '_kojaqom_lat', $raw_lat );
				update_post_meta( $place_id, '_kojaqom_lng', $raw_lng );
			}
		}
	} elseif ( $is_online_place_curr && '' === $address ) {
		update_post_meta( $place_id, '_kojaqom_has_physical_address', '0' );
	}

	if ( '' !== $excerpt ) {
		wp_update_post(
			array(
				'ID'           => $place_id,
				'post_excerpt' => $excerpt,
			)
		);
	}

	$raw_hours = $request->get_param( 'working_hours' );
	if ( is_array( $raw_hours ) ) {
		$allowed_days = array( 'saturday', 'sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday' );
		$clean_hours  = array();
		foreach ( $allowed_days as $day_key ) {
			$entry  = isset( $raw_hours[ $day_key ] ) && is_array( $raw_hours[ $day_key ] ) ? $raw_hours[ $day_key ] : array();
			$closed = ! empty( $entry['closed'] );
			$open   = isset( $entry['open'] ) ? sanitize_text_field( (string) $entry['open'] ) : '09:00';
			$close  = isset( $entry['close'] ) ? sanitize_text_field( (string) $entry['close'] ) : '22:00';
			if ( ! preg_match( '/^\d{2}:\d{2}$/', $open ) ) {
				$open = '09:00';
			}
			if ( ! preg_match( '/^\d{2}:\d{2}$/', $close ) ) {
				$close = '22:00';
			}
			$clean_hours[ $day_key ] = array(
				'open'   => $open,
				'close'  => $close,
				'closed' => $closed,
			);
		}
		update_post_meta( $place_id, '_kojaqom_working_hours', wp_json_encode( $clean_hours ) );
	}

	kojaqom_sync_place_geo_row( $place_id );
	$is_online_place = function_exists( 'kojaqom_is_online_place' ) && kojaqom_is_online_place( $place_id );

	return new WP_REST_Response(
		array(
			'ok'      => true,
			'message' => $is_online_place ? 'اطلاعات کسب‌وکار آنلاین با موفقیت بروزرسانی شد.' : 'اطلاعات مکان با موفقیت بروزرسانی شد.',
		),
		200
	);
}

/**
 * POST /kojaqom/v1/portal/places/{id}/media
 * Allows verified active business owners to upload a featured image or gallery image (JPG/PNG/WebP, max 3MB).
 */
function kojaqom_rest_portal_upload_place_media( WP_REST_Request $request ): WP_REST_Response {
	if ( ! kojaqom_check_rate_limit( 'media_upload_' . get_current_user_id(), 15, 3600 ) ) {
		return new WP_REST_Response( array( 'error' => 'سقف بارگذاری تصویر در ساعت پر شده است. لطفاً کمی بعد تلاش کنید.' ), 429 );
	}

	$place_id = absint( $request['id'] );
	if ( $place_id <= 0 || 'kojaqom_place' !== get_post_type( $place_id ) ) {
		return new WP_REST_Response( array( 'error' => 'مکان یافت نشد.' ), 404 );
	}

	$owner    = kojaqom_get_owner_by_wp_user( get_current_user_id() );
	$is_admin = current_user_can( 'edit_post', $place_id ) || current_user_can( 'kojaqom_manage_owners' );
	if ( ! $is_admin && ( ! kojaqom_is_owner_portal_active( $owner ) || ! kojaqom_owner_owns_place( (int) $owner->id, $place_id ) ) ) {
		return new WP_REST_Response( array( 'error' => 'شما مجاز به بارگذاری تصویر برای این مکان نیستید.' ), 403 );
	}

	$files = $request->get_file_params();
	if ( empty( $files['image'] ) || ! is_array( $files['image'] ) || empty( $files['image']['tmp_name'] ) ) {
		return new WP_REST_Response( array( 'error' => 'هیچ فایلی انتخاب نشده است.' ), 400 );
	}

	$file = $files['image'];
	if ( ! empty( $file['error'] ) || (int) ( $file['size'] ?? 0 ) <= 0 ) {
		return new WP_REST_Response( array( 'error' => 'خطا در دریافت فایل ارسالی.' ), 400 );
	}
	if ( (int) $file['size'] > 3 * 1024 * 1024 ) {
		return new WP_REST_Response( array( 'error' => 'حداکثر حجم مجاز برای هر تصویر ۳ مگابایت است.' ), 400 );
	}

	$allowed_mimes = array(
		'jpg|jpeg|jpe' => 'image/jpeg',
		'png'          => 'image/png',
		'webp'         => 'image/webp',
	);
	$checked = wp_check_filetype_and_ext( (string) $file['tmp_name'], (string) $file['name'], $allowed_mimes );
	$img_info = @getimagesize( (string) $file['tmp_name'] );
	if ( empty( $checked['type'] ) || ! in_array( $checked['type'], array_values( $allowed_mimes ), true ) || false === $img_info ) {
		return new WP_REST_Response( array( 'error' => 'فقط فایل‌های تصویری معتبر با فرمت JPG، PNG یا WebP مجاز هستند.' ), 400 );
	}

	$target      = sanitize_key( (string) $request->get_param( 'target' ) );
	$max_gallery = 30;
	if ( ! $is_admin && function_exists( 'kojaqom_get_place_plan_entitlements' ) ) {
		$media_ent   = kojaqom_get_place_plan_entitlements( $place_id );
		$max_gallery = max( 0, min( 30, (int) ( $media_ent['max_gallery'] ?? 3 ) ) );
	}
	if ( 'gallery' === $target ) {
		if ( ! $is_admin && $max_gallery <= 0 ) {
			return new WP_REST_Response( array( 'error' => 'امکان افزودن تصویر به گالری در پلن فعلی شما فعال نیست. برای فعال‌سازی پلن خود را ارتقا دهید.' ), 403 );
		}
		$existing_raw = (string) get_post_meta( $place_id, '_kojaqom_gallery_ids', true );
		$ids_check    = array_values( array_unique( array_filter( array_map( 'absint', explode( ',', $existing_raw ) ) ) ) );
		if ( count( $ids_check ) >= $max_gallery ) {
			$lim_fa = function_exists( 'kojaqom_fa_digits' ) ? kojaqom_fa_digits( (string) $max_gallery ) : (string) $max_gallery;
			return new WP_REST_Response( array( 'error' => sprintf( 'سقف %s تصویر در گالری مکان بر اساس پلن فعلی شما تکمیل شده است. ابتدا یکی از تصاویر فعلی را حذف کنید یا پلن را ارتقا دهید.', $lim_fa ) ), 400 );
		}
	}

	require_once ABSPATH . 'wp-admin/includes/file.php';
	require_once ABSPATH . 'wp-admin/includes/image.php';
	require_once ABSPATH . 'wp-admin/includes/media.php';

	$uploaded = wp_handle_upload(
		$file,
		array(
			'test_form' => false,
			'mimes'     => $allowed_mimes,
		)
	);
	if ( ! is_array( $uploaded ) || ! empty( $uploaded['error'] ) || empty( $uploaded['file'] ) ) {
		return new WP_REST_Response( array( 'error' => 'ذخیره تصویر روی سرور ناموفق بود.' ), 500 );
	}

	$att_id = wp_insert_attachment(
		array(
			'post_mime_type' => $uploaded['type'],
			'post_title'     => sanitize_file_name( pathinfo( (string) $uploaded['file'], PATHINFO_FILENAME ) ),
			'post_content'   => '',
			'post_status'    => 'inherit',
		),
		$uploaded['file'],
		$place_id
	);
	if ( is_wp_error( $att_id ) || ! $att_id ) {
		return new WP_REST_Response( array( 'error' => 'خطا در ثبت تصویر در کتابخانه رسانه.' ), 500 );
	}

	$meta = wp_generate_attachment_metadata( (int) $att_id, $uploaded['file'] );
	if ( is_array( $meta ) ) {
		wp_update_attachment_metadata( (int) $att_id, $meta );
	}

	if ( 'gallery' === $target ) {
		$existing_raw = (string) get_post_meta( $place_id, '_kojaqom_gallery_ids', true );
		$ids          = array_values( array_unique( array_filter( array_map( 'absint', explode( ',', $existing_raw ) ) ) ) );
		$ids[]        = (int) $att_id;
		update_post_meta( $place_id, '_kojaqom_gallery_ids', implode( ',', array_slice( $ids, 0, max( 1, $max_gallery ) ) ) );
		$msg = 'تصویر جدید به گالری مکان اضافه شد.';
	} else {
		set_post_thumbnail( $place_id, (int) $att_id );
		$msg = 'تصویر شاخص مکان با موفقیت بروزرسانی شد.';
	}

	return new WP_REST_Response(
		array(
			'ok'            => true,
			'attachment_id' => (int) $att_id,
			'url'           => wp_get_attachment_image_url( (int) $att_id, 'medium_large' ) ?: (string) $uploaded['url'],
			'message'       => $msg,
		),
		201
	);
}

/**
 * POST /kojaqom/v1/portal/places/{id}/media/delete
 * Allows verified active owners (or authorized staff) to remove a gallery image or featured image from their place,
 * safely cleaning up orphaned attachment files uploaded exclusively to this place.
 */
function kojaqom_rest_portal_delete_place_media( WP_REST_Request $request ): WP_REST_Response {
	if ( ! kojaqom_check_rate_limit( 'media_delete_' . get_current_user_id(), 30, 3600 ) ) {
		return new WP_REST_Response( array( 'error' => 'تعداد درخواست‌های حذف بیش از حد مجاز است.' ), 429 );
	}

	$place_id = absint( $request['id'] );
	$target   = 'featured' === sanitize_key( (string) $request->get_param( 'target' ) ) ? 'featured' : 'gallery';
	$att_id   = absint( $request->get_param( 'attachment_id' ) );
	if ( $place_id <= 0 || 'kojaqom_place' !== get_post_type( $place_id ) ) {
		return new WP_REST_Response( array( 'error' => 'مکان انتخابی نامعتبر است.' ), 400 );
	}

	$owner    = kojaqom_get_owner_by_wp_user( get_current_user_id() );
	$is_admin = current_user_can( 'edit_post', $place_id ) || current_user_can( 'kojaqom_manage_owners' );
	if ( ! $is_admin && ( ! kojaqom_is_owner_portal_active( $owner ) || ! kojaqom_owner_owns_place( (int) $owner->id, $place_id ) ) ) {
		return new WP_REST_Response( array( 'error' => 'شما مجاز به حذف تصویر این مکان نیستید.' ), 403 );
	}

	$existing_raw = (string) get_post_meta( $place_id, '_kojaqom_gallery_ids', true );
	$ids          = array_values( array_unique( array_filter( array_map( 'absint', explode( ',', $existing_raw ) ) ) ) );

	if ( 'featured' === $target ) {
		$thumb_id = function_exists( 'get_post_thumbnail_id' ) ? (int) get_post_thumbnail_id( $place_id ) : 0;
		if ( $thumb_id <= 0 ) {
			return new WP_REST_Response( array( 'error' => 'تصویر شاخصی برای این مکان ثبت نشده است.' ), 404 );
		}
		if ( function_exists( 'delete_post_thumbnail' ) ) {
			delete_post_thumbnail( $place_id );
		} else {
			delete_post_meta( $place_id, '_thumbnail_id' );
		}
		// Delete orphaned attachment file only if attached directly to this place and not also in gallery.
		if ( ! in_array( $thumb_id, $ids, true ) && function_exists( 'get_post_field' ) && function_exists( 'wp_delete_attachment' ) && (int) get_post_field( 'post_parent', $thumb_id ) === $place_id ) {
			wp_delete_attachment( $thumb_id, true );
		}
		return new WP_REST_Response(
			array(
				'ok'      => true,
				'message' => 'تصویر شاخص مکان با موفقیت حذف شد.',
			),
			200
		);
	}

	if ( $att_id <= 0 || ! in_array( $att_id, $ids, true ) ) {
		return new WP_REST_Response( array( 'error' => 'این تصویر در گالری مکان یافت نشد.' ), 404 );
	}

	$remaining = array_values( array_diff( $ids, array( $att_id ) ) );
	update_post_meta( $place_id, '_kojaqom_gallery_ids', implode( ',', $remaining ) );

	$thumb_id = function_exists( 'get_post_thumbnail_id' ) ? (int) get_post_thumbnail_id( $place_id ) : 0;
	if ( $att_id !== $thumb_id && function_exists( 'get_post_field' ) && function_exists( 'wp_delete_attachment' ) && (int) get_post_field( 'post_parent', $att_id ) === $place_id ) {
		wp_delete_attachment( $att_id, true );
	}

	return new WP_REST_Response(
		array(
			'ok'      => true,
			'message' => 'تصویر از گالری مکان حذف شد.',
		),
		200
	);
}

/**
 * Helper: Locate non-admin WordPress user ID for an Iranian mobile number.
 * Checks active business owners first; when `$portal_only` is false (e.g. `/my-account/`),
 * also checks `kojaqom_mobile` user meta. Always excludes `manage_options` administrators.
 */
function kojaqom_find_wp_user_by_mobile( string $mobile, bool $portal_only = true ): int {
	$norm = function_exists( 'kojaqom_normalize_iran_mobile' ) ? kojaqom_normalize_iran_mobile( $mobile ) : '';
	if ( '' === $norm ) {
		return 0;
	}
	global $wpdb;
	$t      = kojaqom_get_tables();
	$owners = $wpdb->get_results( "SELECT wp_user_id, phone FROM {$t['owners']} WHERE wp_user_id > 0 AND portal_enabled = 1" );
	foreach ( (array) $owners as $o ) {
		if ( kojaqom_normalize_iran_mobile( (string) $o->phone ) === $norm ) {
			$uid = (int) $o->wp_user_id;
			if ( $uid > 0 && ! user_can( $uid, 'manage_options' ) ) {
				return $uid;
			}
		}
	}

	if ( ! $portal_only && function_exists( 'get_users' ) ) {
		$matched = get_users(
			array(
				'meta_key'   => 'kojaqom_mobile',
				'meta_value' => $norm,
				'number'     => 1,
				'fields'     => 'ID',
			)
		);
		if ( ! empty( $matched ) ) {
			$uid = (int) $matched[0];
			if ( $uid > 0 && ! user_can( $uid, 'manage_options' ) ) {
				return $uid;
			}
		}
	}

	return 0;
}

/**
 * POST /kojaqom/v1/auth/otp-request - Send 6-digit SMS OTP code via Melipayamak / Kavenegar.
 */
function kojaqom_rest_auth_otp_request( WP_REST_Request $request ): WP_REST_Response {
	if ( ! kojaqom_check_honeypot( $request ) ) {
		return new WP_REST_Response( array( 'ok' => true, 'message' => 'در صورت ثبت بودن شماره، کد تایید پیامک شد.' ), 200 );
	}
	if ( ! kojaqom_check_rate_limit( 'otp_req', 5, 600 ) ) {
		return new WP_REST_Response( array( 'error' => 'تعداد درخواست کد تایید بیش از حد مجاز است. لطفاً ۱۰ دقیقه صبر کنید.' ), 429 );
	}
	if ( function_exists( 'kojaqom_verify_turnstile_token' ) && ! kojaqom_verify_turnstile_token( (string) $request->get_param( 'cf-turnstile-response' ) ) ) {
		return new WP_REST_Response( array( 'error' => 'تایید امنیتی (ضدربات) نامعتبر است. لطفاً مجدداً تلاش کنید.' ), 400 );
	}

	if ( ! function_exists( 'kojaqom_is_sms_ready' ) || ! kojaqom_is_sms_ready() || ! function_exists( 'kojaqom_send_sms' ) ) {
		return new WP_REST_Response( array( 'error' => 'ورود با پیامک در تنظیمات سامانه فعال یا پیکربندی نشده است.' ), 400 );
	}

	$mobile  = kojaqom_normalize_iran_mobile( (string) $request->get_param( 'phone' ) );
	$context = 'account' === sanitize_key( (string) $request->get_param( 'context' ) ) ? 'account' : 'portal';
	if ( '' === $mobile ) {
		return new WP_REST_Response( array( 'error' => 'شماره موبایل معتبر وارد کنید (مثال: 09123456789).' ), 400 );
	}

	if ( ! kojaqom_check_rate_limit( 'otp_phone_' . $mobile, 3, 600 ) ) {
		return new WP_REST_Response( array( 'error' => 'کد تایید اخیراً ارسال شده است. لطفاً چند دقیقه دیگر مجدداً تلاش کنید.' ), 429 );
	}

	$wp_user_id = kojaqom_find_wp_user_by_mobile( $mobile, 'portal' === $context );
	if ( $wp_user_id <= 0 ) {
		// Generic response to avoid enumerating registered phone numbers.
		return new WP_REST_Response( array( 'ok' => true, 'message' => 'در صورت ثبت بودن شماره موبایل در سامانه، کد تایید ۶ رقمی ارسال شد.' ), 200 );
	}

	$code = (string) random_int( 100000, 999999 );
	set_transient(
		'kq_otp_' . md5( $mobile ),
		array(
			'hash'     => wp_hash_password( $code ),
			'user_id'  => $wp_user_id,
			'context'  => $context,
			'attempts' => 0,
		),
		5 * MINUTE_IN_SECONDS
	);

	$sent = kojaqom_send_sms(
		$mobile,
		sprintf( 'کد ورود یک‌بارمصرف شما به کجاقم: %s (اعتبار ۵ دقیقه)', $code ),
		array(
			'event'  => 'auth.otp',
			'tokens' => array( $code ),
		)
	);
	if ( ! is_array( $sent ) || empty( $sent['ok'] ) ) {
		delete_transient( 'kq_otp_' . md5( $mobile ) );
		return new WP_REST_Response( array( 'error' => 'ارسال پیامک تایید با خطا مواجه شد. لطفاً با نام کاربری و رمز عبور وارد شوید.' ), 500 );
	}

	return new WP_REST_Response( array( 'ok' => true, 'message' => 'در صورت ثبت بودن شماره موبایل در سامانه، کد تایید ۶ رقمی ارسال شد.' ), 200 );
}

/**
 * POST /kojaqom/v1/auth/otp-verify - Verify 6-digit SMS OTP code and sign the user in.
 */
function kojaqom_rest_auth_otp_verify( WP_REST_Request $request ): WP_REST_Response {
	if ( ! kojaqom_check_rate_limit( 'otp_verify', 10, 600 ) ) {
		return new WP_REST_Response( array( 'error' => 'تعداد تلاش‌های ورود بیش از حد مجاز است.' ), 429 );
	}

	$mobile = kojaqom_normalize_iran_mobile( (string) $request->get_param( 'phone' ) );
	$code   = preg_replace( '/[^0-9]/', '', strtr( (string) $request->get_param( 'code' ), array( '۰' => '0', '۱' => '1', '۲' => '2', '۳' => '3', '۴' => '4', '۵' => '5', '۶' => '6', '۷' => '7', '۸' => '8', '۹' => '9' ) ) );
	if ( '' === $mobile || 6 !== strlen( $code ) ) {
		return new WP_REST_Response( array( 'error' => 'شماره موبایل و کد تایید ۶ رقمی را به درستی وارد کنید.' ), 400 );
	}

	if ( ! kojaqom_check_rate_limit( 'otp_verify_phone_' . $mobile, 8, 600 ) ) {
		return new WP_REST_Response( array( 'error' => 'تعداد تلاش‌های ورود برای این شماره بیش از حد مجاز است. لطفاً ۱۰ دقیقه صبر کنید.' ), 429 );
	}

	$tkey = 'kq_otp_' . md5( $mobile );
	$data = get_transient( $tkey );
	if ( ! is_array( $data ) || empty( $data['hash'] ) || empty( $data['user_id'] ) ) {
		return new WP_REST_Response( array( 'error' => 'کد تایید منقضی یا نامعتبر است. لطفاً کد جدید دریافت کنید.' ), 400 );
	}

	$attempts = (int) ( $data['attempts'] ?? 0 );
	if ( $attempts >= 5 ) {
		delete_transient( $tkey );
		return new WP_REST_Response( array( 'error' => 'تعداد دفعات ورود کد اشتباه به سقف رسید. لطفاً کد جدید درخواست کنید.' ), 429 );
	}

	if ( ! wp_check_password( $code, (string) $data['hash'] ) ) {
		$data['attempts'] = $attempts + 1;
		set_transient( $tkey, $data, 5 * MINUTE_IN_SECONDS );
		return new WP_REST_Response( array( 'error' => 'کد تایید واردشده صحیح نیست.' ), 401 );
	}

	delete_transient( $tkey );
	$uid     = (int) $data['user_id'];
	$context = 'account' === ( $data['context'] ?? 'portal' ) ? 'account' : 'portal';
	if ( user_can( $uid, 'manage_options' ) ) {
		return new WP_REST_Response( array( 'error' => 'ورود مدیران کل تنها از طریق نام کاربری و رمز عبور مجاز است.' ), 403 );
	}
	if ( 'portal' === $context ) {
		$owner  = kojaqom_get_owner_by_wp_user( $uid );
		$can_in = function_exists( 'kojaqom_can_owner_use_tickets' ) ? kojaqom_can_owner_use_tickets( $owner ) : kojaqom_is_owner_portal_active( $owner );
		if ( ! $owner || ! $can_in ) {
			return new WP_REST_Response( array( 'error' => 'دسترسی پنل کسب‌وکار برای این حساب فعال نیست.' ), 403 );
		}
	}

	$wp_user = get_userdata( $uid );
	wp_set_current_user( $uid );
	wp_set_auth_cookie( $uid, false );
	if ( $wp_user instanceof WP_User ) {
		do_action( 'wp_login', $wp_user->user_login, $wp_user );
	}

	if ( function_exists( 'kojaqom_log_system_event' ) ) {
		kojaqom_log_system_event(
			array(
				'log_type'  => 'audit',
				'event_key' => 'auth.otp_login',
				'status'    => 'ok',
				'actor_id'  => $uid,
				'recipient' => $mobile,
				'summary'   => 'ورود موفق کاربر از طریق رمز یک‌بارمصرف پیامکی.',
			)
		);
	}

	$default_redirect = 'account' === $context
		? kojaqom_get_page_url( 'account', 'my-account' )
		: kojaqom_get_page_url( 'business_portal', 'business-portal' );
	$raw_redirect     = trim( (string) $request->get_param( 'redirect_to' ) );
	$redirect         = '' !== $raw_redirect && function_exists( 'wp_validate_redirect' )
		? wp_validate_redirect( esc_url_raw( $raw_redirect ), $default_redirect )
		: $default_redirect;

	$payload = array(
		'ok'       => true,
		'message'  => 'ورود با موفقیت انجام شد. در حال انتقال...',
		'redirect' => $redirect,
	);
	if ( ! empty( $request->get_param( 'issue_jwt' ) ) && function_exists( 'kojaqom_jwt_is_enabled' ) && kojaqom_jwt_is_enabled() && function_exists( 'kojaqom_jwt_issue_token_pair' ) && $wp_user instanceof WP_User ) {
		$payload['jwt'] = kojaqom_jwt_issue_token_pair( $wp_user );
	}

	return new WP_REST_Response( $payload, 200 );
}

/**
 * POST /kojaqom/v1/crm/leads/{id}/stage
 */
function kojaqom_rest_crm_update_lead_stage( WP_REST_Request $request ): WP_REST_Response {
	$lead_id = absint( $request['id'] );
	$stage   = sanitize_key( (string) $request->get_param( 'stage' ) );

	$allowed_stages = array(
		'new_lead',
		'contacted',
		'awaiting_docs',
		'published_free',
		'upsell_pitched',
		'active_vip',
		'rejected',
	);

	if ( ! in_array( $stage, $allowed_stages, true ) ) {
		return new WP_REST_Response( array( 'error' => 'مرحله نامعتبر است.' ), 400 );
	}

	global $wpdb;
	$t = kojaqom_get_tables();

	$status = 'rejected' === $stage ? 'rejected' : ( in_array( $stage, array( 'published_free', 'active_vip' ), true ) ? 'approved' : 'pending' );

	$wpdb->update(
		$t['leads'],
		array(
			'crm_stage'  => $stage,
			'status'     => $status,
			'updated_at' => current_time( 'mysql' ),
		),
		array( 'id' => $lead_id ),
		array( '%s', '%s', '%s' ),
		array( '%d' )
	);

	return new WP_REST_Response( array( 'ok' => true, 'stage' => $stage ), 200 );
}

/**
 * GET /kojaqom/v1/pages-content
 */
function kojaqom_rest_get_pages_content(): WP_REST_Response {
	return new WP_REST_Response(
		array(
			'ok'      => true,
			'content' => kojaqom_get_pages_content(),
		),
		200
	);
}

/**
 * POST /kojaqom/v1/pages-content
 */
function kojaqom_rest_update_pages_content( WP_REST_Request $request ): WP_REST_Response {
	$payload = $request->get_param( 'content' );
	if ( ! is_array( $payload ) || empty( $payload ) ) {
		return new WP_REST_Response( array( 'error' => 'محتوای ارسالی معتبر نیست.' ), 400 );
	}

	$sanitized = kojaqom_sanitize_pages_content( $payload );
	update_option( 'kojaqom_pages_content', $sanitized );

	return new WP_REST_Response(
		array(
			'ok'      => true,
			'content' => $sanitized,
		),
		200
	);
}

/**
 * POST /kojaqom/v1/portal/offers
 * Allows verified active owners to create timed discounts & coupon codes within their active plan's quota.
 */
function kojaqom_rest_portal_create_offer( WP_REST_Request $request ): WP_REST_Response {
	if ( ! kojaqom_check_rate_limit( 'portal_offer_' . get_current_user_id(), 15, 3600 ) ) {
		return new WP_REST_Response( array( 'error' => 'تعداد درخواست‌های ثبت تخفیف بیش از حد مجاز است. لطفاً کمی بعد تلاش کنید.' ), 429 );
	}

	$owner    = kojaqom_get_owner_by_wp_user( get_current_user_id() );
	$is_admin = current_user_can( 'kojaqom_manage_campaigns' );
	if ( ! $is_admin && ! kojaqom_is_owner_portal_active( $owner ) ) {
		return new WP_REST_Response( array( 'error' => 'دسترسی پنل کسب‌وکار شما فعال نیست.' ), 403 );
	}

	$owner_id = $owner ? (int) $owner->id : absint( $request->get_param( 'owner_id' ) );
	$place_id = absint( $request->get_param( 'place_id' ) );
	if ( $place_id <= 0 || 'kojaqom_place' !== get_post_type( $place_id ) ) {
		return new WP_REST_Response( array( 'error' => 'لطفاً یک کسب‌وکار معتبر انتخاب کنید.' ), 400 );
	}
	if ( ! $is_admin && ( $owner_id <= 0 || ! kojaqom_owner_owns_place( $owner_id, $place_id ) ) ) {
		return new WP_REST_Response( array( 'error' => 'کسب‌وکار انتخابی متعلق به حساب شما نیست.' ), 403 );
	}
	if ( $owner_id <= 0 ) {
		$owner_id = absint( get_post_meta( $place_id, '_kojaqom_owner_id', true ) );
	}

	global $wpdb;
	$t   = kojaqom_get_tables();
	$now = current_time( 'mysql' );

	// Enforce active plan's `max_offers` quota server-side.
	if ( ! $is_admin && function_exists( 'kojaqom_get_place_plan_entitlements' ) ) {
		$ent        = kojaqom_get_place_plan_entitlements( $place_id );
		$max_offers = max( 0, (int) ( $ent['max_offers'] ?? 0 ) );
		if ( $max_offers <= 0 ) {
			return new WP_REST_Response( array( 'error' => 'ثبت تخفیف و کد تخفیف زمان‌دار در پلن فعلی شما فعال نیست. برای فعال‌سازی، پلن خود را به «برگزیده» یا «VIP» ارتقا دهید.' ), 403 );
		}
		$active_cnt = (int) $wpdb->get_var(
			$wpdb->prepare(
				"SELECT COUNT(*) FROM {$t['offers']} WHERE place_id = %d AND status IN ('active','pending') AND expires_at >= %s",
				$place_id,
				$now
			)
		);
		if ( $active_cnt >= $max_offers ) {
			$lim_fa = function_exists( 'kojaqom_fa_digits' ) ? kojaqom_fa_digits( (string) $max_offers ) : (string) $max_offers;
			return new WP_REST_Response( array( 'error' => sprintf( 'سقف %s تخفیف فعال هم‌زمان برای این کسب‌وکار تکمیل شده است. ابتدا یکی از تخفیف‌های فعلی را حذف کنید یا پلن را ارتقا دهید.', $lim_fa ) ), 403 );
		}
	}

	$title          = mb_substr( sanitize_text_field( (string) $request->get_param( 'title' ) ), 0, 180 );
	$discount_label = mb_substr( sanitize_text_field( (string) $request->get_param( 'discount_label' ) ), 0, 60 );
	$raw_code       = strtoupper( trim( (string) $request->get_param( 'coupon_code' ) ) );
	$coupon_code    = mb_substr( preg_replace( '/[^A-Z0-9_-]/', '', $raw_code ), 0, 32 );
	$description    = mb_substr( sanitize_textarea_field( (string) $request->get_param( 'description' ) ), 0, 800 );
	$offer_scope    = sanitize_key( (string) $request->get_param( 'offer_scope' ) );
	$expires_raw    = sanitize_text_field( (string) $request->get_param( 'expires_at' ) );

	if ( '' === $title || '' === $discount_label ) {
		return new WP_REST_Response( array( 'error' => 'عنوان پیشنهاد و مقدار/عنوان تخفیف (مثلاً ۲۰٪ تخفیف) الزامی است.' ), 400 );
	}
	if ( ! preg_match( '/^\d{4}-\d{2}-\d{2}$/', $expires_raw ) ) {
		return new WP_REST_Response( array( 'error' => 'لطفاً تاریخ انقضای معتبر انتخاب کنید.' ), 400 );
	}
	$today_str = wp_date( 'Y-m-d' );
	$max_str   = wp_date( 'Y-m-d', time() + 180 * DAY_IN_SECONDS );
	if ( $expires_raw < $today_str ) {
		return new WP_REST_Response( array( 'error' => 'تاریخ انقضای تخفیف نمی‌تواند در گذشته باشد.' ), 400 );
	}
	if ( $expires_raw > $max_str ) {
		$expires_raw = $max_str;
	}
	$expires_sql = $expires_raw . ' 23:59:59';

	$is_online_place = function_exists( 'kojaqom_is_online_place' ) && kojaqom_is_online_place( $place_id );
	$has_phys_addr   = $is_online_place && '1' === (string) get_post_meta( $place_id, '_kojaqom_has_physical_address', true );
	if ( ! in_array( $offer_scope, array( 'in_person', 'online', 'both' ), true ) ) {
		$offer_scope = $is_online_place ? 'online' : 'in_person';
	}
	if ( $is_online_place && ! $has_phys_addr && 'in_person' === $offer_scope ) {
		$offer_scope = 'online';
	}

	// Verified owners publish immediately; unverified owners go to CRM moderation queue.
	$status = ( $is_admin || ( $owner && ! empty( $owner->verified ) ) ) ? 'active' : 'pending';

	$wpdb->insert(
		$t['offers'],
		array(
			'owner_id'       => $owner_id,
			'place_id'       => $place_id,
			'title'          => $title,
			'description'    => $description,
			'coupon_code'    => $coupon_code,
			'discount_label' => $discount_label,
			'offer_scope'    => $offer_scope,
			'starts_at'      => $now,
			'expires_at'     => $expires_sql,
			'status'         => $status,
			'usage_clicks'   => 0,
			'created_at'     => $now,
			'updated_at'     => $now,
		),
		array( '%d', '%d', '%s', '%s', '%s', '%s', '%s', '%s', '%s', '%s', '%d', '%s', '%s' )
	);

	$msg = 'active' === $status
		? 'تخفیف زمان‌دار شما با موفقیت منتشر شد و در صفحه پیشنهاد ویژه و کارت کسب‌وکار نمایش داده می‌شود.'
		: 'تخفیف زمان‌دار ثبت شد و پس از تایید مدیریت کجاقم منتشر خواهد شد.';

	return new WP_REST_Response(
		array(
			'ok'       => true,
			'offer_id' => (int) $wpdb->insert_id,
			'status'   => $status,
			'message'  => $msg,
		),
		201
	);
}

/**
 * POST /kojaqom/v1/portal/offers/{id}/delete
 * Allows active owner (or CRM campaign manager) to delete an owned timed offer.
 */
function kojaqom_rest_portal_delete_offer( WP_REST_Request $request ): WP_REST_Response {
	if ( ! kojaqom_check_rate_limit( 'portal_offer_del_' . get_current_user_id(), 25, 3600 ) ) {
		return new WP_REST_Response( array( 'error' => 'تعداد درخواست‌های حذف تخفیف بیش از حد مجاز است.' ), 429 );
	}
	global $wpdb;
	$t        = kojaqom_get_tables();
	$offer_id = absint( $request['id'] );
	$offer    = $wpdb->get_row( $wpdb->prepare( "SELECT * FROM {$t['offers']} WHERE id = %d", $offer_id ) );
	if ( ! $offer ) {
		return new WP_REST_Response( array( 'error' => 'تخفیف مورد نظر یافت نشد.' ), 404 );
	}

	$owner    = kojaqom_get_owner_by_wp_user( get_current_user_id() );
	$is_admin = current_user_can( 'kojaqom_manage_campaigns' );
	if ( ! $is_admin && ( ! kojaqom_is_owner_portal_active( $owner ) || (int) $offer->owner_id !== (int) $owner->id ) ) {
		return new WP_REST_Response( array( 'error' => 'شما مجاز به حذف این تخفیف نیستید.' ), 403 );
	}

	$wpdb->delete( $t['offers'], array( 'id' => $offer_id ), array( '%d' ) );

	return new WP_REST_Response(
		array(
			'ok'      => true,
			'message' => 'تخفیف زمان‌دار با موفقیت حذف شد.',
		),
		200
	);
}

/**
 * POST /kojaqom/v1/offers/{id}/copy
 * Public rate-limited counter when a visitor copies/reveals an active coupon code.
 */
function kojaqom_rest_track_offer_copy( WP_REST_Request $request ): WP_REST_Response {
	if ( ! kojaqom_check_rate_limit( 'offer_copy', 40, 300 ) ) {
		return new WP_REST_Response( array( 'ok' => false ), 429 );
	}

	global $wpdb;
	$t        = kojaqom_get_tables();
	$offer_id = absint( $request['id'] );
	if ( $offer_id <= 0 ) {
		return new WP_REST_Response( array( 'ok' => false ), 400 );
	}

	$offer_row = $wpdb->get_row( $wpdb->prepare( "SELECT id, place_id, status FROM {$t['offers']} WHERE id = %d", $offer_id ) );
	if ( ! $offer_row || 'active' !== (string) $offer_row->status ) {
		return new WP_REST_Response( array( 'ok' => false, 'error' => 'offer_unavailable' ), 404 );
	}
	if ( function_exists( 'kojaqom_is_place_publicly_unavailable' ) && kojaqom_is_place_publicly_unavailable( (int) $offer_row->place_id ) ) {
		return new WP_REST_Response( array( 'ok' => false, 'error' => 'place_unavailable' ), 403 );
	}

	$ip      = kojaqom_get_client_ip();
	$dedup_k = 'kq_offcp_' . md5( $ip . '|' . $offer_id );
	if ( get_transient( $dedup_k ) ) {
		return new WP_REST_Response( array( 'ok' => true, 'dedup' => true ), 200 );
	}

	$updated = $wpdb->query(
		$wpdb->prepare(
			"UPDATE {$t['offers']} SET usage_clicks = usage_clicks + 1 WHERE id = %d AND status = 'active'",
			$offer_id
		)
	);
	if ( $updated ) {
		set_transient( $dedup_k, 1, 120 );
	}

	return new WP_REST_Response( array( 'ok' => true ), 200 );
}

/**
 * POST /kojaqom/v1/admin/maps/estimate
 * Returns tile inventory count & estimated disk usage for a Qom Province preset + zoom range.
 */
function kojaqom_rest_admin_maps_estimate( WP_REST_Request $request ): WP_REST_Response {
	if ( ! function_exists( 'kojaqom_enumerate_preset_tiles' ) ) {
		return new WP_REST_Response( array( 'error' => 'ماژول نقشه آفلاین در دسترس نیست.' ), 500 );
	}
	$preset   = sanitize_key( (string) $request->get_param( 'preset' ) );
	$min_zoom = absint( $request->get_param( 'min_zoom' ) ?: 9 );
	$max_zoom = absint( $request->get_param( 'max_zoom' ) ?: 13 );
	$with_lst = ! empty( $request->get_param( 'include_list' ) );

	$inv = kojaqom_enumerate_preset_tiles( $preset ?: 'qom_province', $min_zoom, $max_zoom, $with_lst );
	return new WP_REST_Response(
		array(
			'ok'          => true,
			'preset'      => $inv['preset'],
			'min_zoom'    => $inv['min_zoom'],
			'max_zoom'    => $inv['max_zoom'],
			'total_tiles' => $inv['total_tiles'],
			'est_mb'      => $inv['est_mb'],
			'capped'      => $inv['capped'],
			'max_allowed' => $inv['max_allowed'],
			'pack_id'     => 'v-' . gmdate( 'Ymd-His' ),
			'tiles'       => $with_lst ? $inv['tiles'] : array(),
		),
		200
	);
}

/**
 * POST /kojaqom/v1/admin/maps/download-batch
 * Downloads up to 15 tiles per request into a staging version folder so cPanel PHP never times out.
 */
function kojaqom_rest_admin_maps_download_batch( WP_REST_Request $request ): WP_REST_Response {
	if ( ! function_exists( 'kojaqom_download_offline_tile_batch' ) ) {
		return new WP_REST_Response( array( 'error' => 'ماژول نقشه آفلاین در دسترس نیست.' ), 500 );
	}
	$pack_id      = sanitize_file_name( (string) $request->get_param( 'pack_id' ) );
	$preset       = sanitize_key( (string) $request->get_param( 'preset' ) );
	$template_url = trim( sanitize_text_field( (string) $request->get_param( 'template_url' ) ) );
	$tiles        = $request->get_param( 'tiles' );
	if ( ! is_array( $tiles ) || empty( $tiles ) ) {
		return new WP_REST_Response( array( 'error' => 'لیست کاشی‌های این دسته خالی است.' ), 400 );
	}

	$res = kojaqom_download_offline_tile_batch( $pack_id, $tiles, $template_url, $preset ?: 'qom_province' );
	if ( empty( $res['ok'] ) ) {
		return new WP_REST_Response( array( 'error' => (string) ( $res['error'] ?? 'خطا در دانلود کاشی‌ها.' ) ), 400 );
	}
	return new WP_REST_Response( $res, 200 );
}

/**
 * POST /kojaqom/v1/admin/maps/activate-pack
 * Atomically activates a newly downloaded offline map pack and refreshes browser cache-buster version.
 */
function kojaqom_rest_admin_maps_activate_pack( WP_REST_Request $request ): WP_REST_Response {
	if ( ! function_exists( 'kojaqom_activate_offline_map_pack' ) ) {
		return new WP_REST_Response( array( 'error' => 'ماژول نقشه آفلاین در دسترس نیست.' ), 500 );
	}
	$pack_id = sanitize_file_name( (string) $request->get_param( 'pack_id' ) );
	$source  = sanitize_key( (string) $request->get_param( 'switch_source' ) );
	$res     = kojaqom_activate_offline_map_pack( $pack_id, $source );
	if ( empty( $res['ok'] ) ) {
		return new WP_REST_Response( array( 'error' => (string) ( $res['error'] ?? 'امکان فعال‌سازی بسته نقشه وجود ندارد.' ) ), 400 );
	}
	return new WP_REST_Response( $res, 200 );
}

/**
 * POST /kojaqom/v1/portal/offers/{id}/update
 * Allows active owners (or CRM campaign managers) to edit an existing timed discount/coupon in place.
 */
function kojaqom_rest_portal_update_offer( WP_REST_Request $request ): WP_REST_Response {
	if ( ! is_user_logged_in() ) {
		return new WP_REST_Response( array( 'error' => 'برای ویرایش تخفیف ابتدا وارد حساب کاربری خود شوید.' ), 401 );
	}
	if ( ! kojaqom_check_rate_limit( 'portal_offer_upd_' . get_current_user_id(), 25, 3600 ) ) {
		return new WP_REST_Response( array( 'error' => 'تعداد درخواست‌های ویرایش تخفیف بیش از حد مجاز است.' ), 429 );
	}

	global $wpdb;
	$t        = kojaqom_get_tables();
	$offer_id = absint( $request['id'] );
	$offer    = $wpdb->get_row( $wpdb->prepare( "SELECT * FROM {$t['offers']} WHERE id = %d", $offer_id ) );
	if ( ! $offer ) {
		return new WP_REST_Response( array( 'error' => 'تخفیف مورد نظر یافت نشد.' ), 404 );
	}

	$owner    = kojaqom_get_owner_by_wp_user( get_current_user_id() );
	$is_admin = current_user_can( 'kojaqom_manage_campaigns' );
	if ( ! $is_admin && ( ! kojaqom_is_owner_portal_active( $owner ) || (int) $offer->owner_id !== (int) $owner->id ) ) {
		return new WP_REST_Response( array( 'error' => 'شما مجاز به ویرایش این تخفیف نیستید.' ), 403 );
	}

	$title          = mb_substr( sanitize_text_field( (string) $request->get_param( 'title' ) ), 0, 180 );
	$discount_label = mb_substr( sanitize_text_field( (string) $request->get_param( 'discount_label' ) ), 0, 60 );
	$raw_code       = strtoupper( trim( (string) $request->get_param( 'coupon_code' ) ) );
	$coupon_code    = mb_substr( preg_replace( '/[^A-Z0-9_-]/', '', $raw_code ), 0, 32 );
	$description    = mb_substr( sanitize_textarea_field( (string) $request->get_param( 'description' ) ), 0, 800 );
	$offer_scope    = sanitize_key( (string) $request->get_param( 'offer_scope' ) );
	$expires_raw    = sanitize_text_field( (string) $request->get_param( 'expires_at' ) );

	if ( '' === $title || '' === $discount_label ) {
		return new WP_REST_Response( array( 'error' => 'عنوان پیشنهاد و مقدار تخفیف الزامی است.' ), 400 );
	}
	if ( ! preg_match( '/^\d{4}-\d{2}-\d{2}$/', $expires_raw ) ) {
		return new WP_REST_Response( array( 'error' => 'تاریخ انقضای واردشده معتبر نیست.' ), 400 );
	}
	$today_str = wp_date( 'Y-m-d' );
	$max_str   = wp_date( 'Y-m-d', time() + 180 * DAY_IN_SECONDS );
	if ( $expires_raw < $today_str ) {
		return new WP_REST_Response( array( 'error' => 'تاریخ انقضای تخفیف نمی‌تواند در گذشته باشد.' ), 400 );
	}
	if ( $expires_raw > $max_str ) {
		$expires_raw = $max_str;
	}
	$expires_sql = $expires_raw . ' 23:59:59';

	$place_id        = (int) $offer->place_id;
	$is_online_place = function_exists( 'kojaqom_is_online_place' ) && kojaqom_is_online_place( $place_id );
	$has_phys_addr   = $is_online_place && '1' === (string) get_post_meta( $place_id, '_kojaqom_has_physical_address', true );
	if ( ! in_array( $offer_scope, array( 'in_person', 'online', 'both' ), true ) ) {
		$offer_scope = (string) ( $offer->offer_scope ?: ( $is_online_place ? 'online' : 'in_person' ) );
	}
	if ( $is_online_place && ! $has_phys_addr && 'in_person' === $offer_scope ) {
		$offer_scope = 'online';
	}

	$new_status = (string) $offer->status;
	if ( 'expired' === $new_status ) {
		$new_status = ( $is_admin || ( $owner && ! empty( $owner->verified ) ) ) ? 'active' : 'pending';
	}

	$wpdb->update(
		$t['offers'],
		array(
			'title'          => $title,
			'discount_label' => $discount_label,
			'coupon_code'    => $coupon_code,
			'description'    => $description,
			'offer_scope'    => $offer_scope,
			'expires_at'     => $expires_sql,
			'status'         => $new_status,
			'updated_at'     => current_time( 'mysql' ),
		),
		array( 'id' => $offer_id ),
		array( '%s', '%s', '%s', '%s', '%s', '%s', '%s', '%s' ),
		array( '%d' )
	);

	return new WP_REST_Response(
		array(
			'ok'       => true,
			'offer_id' => $offer_id,
			'status'   => $new_status,
			'message'  => 'تخفیف زمان‌دار با موفقیت بروزرسانی شد.',
		),
		200
	);
}

/**
 * POST /kojaqom/v1/auth/register
 * Native citizen registration (least-privilege `subscriber` role) independent of WordPress `users_can_register`.
 */
function kojaqom_rest_auth_register( WP_REST_Request $request ): WP_REST_Response {
	if ( is_user_logged_in() ) {
		return new WP_REST_Response( array( 'error' => 'شما هم‌اکنون وارد حساب کاربری خود شده‌اید.' ), 400 );
	}
	if ( ! kojaqom_check_honeypot( $request ) ) {
		return new WP_REST_Response( array( 'ok' => true, 'message' => 'حساب کاربری ایجاد شد.' ), 201 );
	}
	if ( ! kojaqom_check_rate_limit( 'auth_register', 6, 3600 ) ) {
		return new WP_REST_Response( array( 'error' => 'تعداد درخواست‌های ثبت‌نام از این آی‌پی بیش از حد مجاز است. لطفاً ساعتی بعد تلاش کنید.' ), 429 );
	}
	if ( function_exists( 'kojaqom_verify_turnstile_token' ) && ! kojaqom_verify_turnstile_token( (string) $request->get_param( 'cf-turnstile-response' ) ) ) {
		return new WP_REST_Response( array( 'error' => 'تایید امنیتی (ضدربات) نامعتبر است. لطفاً مجدداً تلاش کنید.' ), 400 );
	}

	$name     = mb_substr( sanitize_text_field( (string) $request->get_param( 'name' ) ), 0, 100 );
	$email    = sanitize_email( (string) $request->get_param( 'email' ) );
	$password = (string) $request->get_param( 'password' );
	$raw_mob  = trim( (string) $request->get_param( 'mobile' ) );
	$mobile   = '' !== $raw_mob && function_exists( 'kojaqom_normalize_iran_mobile' ) ? kojaqom_normalize_iran_mobile( $raw_mob ) : '';

	if ( '' === $name || mb_strlen( $name ) < 2 ) {
		return new WP_REST_Response( array( 'error' => 'لطفاً نام و نام خانوادگی خود را وارد کنید.' ), 400 );
	}
	if ( '' === $email || ! is_email( $email ) ) {
		return new WP_REST_Response( array( 'error' => 'لطفاً یک نشانی ایمیل معتبر وارد کنید.' ), 400 );
	}
	if ( strlen( $password ) < 8 || strlen( $password ) > 128 ) {
		return new WP_REST_Response( array( 'error' => 'رمز عبور باید حداقل ۸ کاراکتر باشد.' ), 400 );
	}
	if ( '' !== $raw_mob && '' === $mobile ) {
		return new WP_REST_Response( array( 'error' => 'شماره موبایل معتبر وارد کنید (مثال: 09123456789) یا این فیلد را خالی بگذارید.' ), 400 );
	}
	if ( email_exists( $email ) ) {
		return new WP_REST_Response( array( 'error' => 'این ایمیل قبلاً در سامانه ثبت شده است. لطفاً وارد شوید یا رمز عبور خود را بازیابی کنید.' ), 409 );
	}
	if ( '' !== $mobile && function_exists( 'kojaqom_is_mobile_taken_by_other' ) && kojaqom_is_mobile_taken_by_other( $mobile, 0 ) ) {
		return new WP_REST_Response( array( 'error' => 'این شماره موبایل قبلاً برای حساب دیگری ثبت شده است.' ), 409 );
	}

	$base_login = sanitize_user( strstr( $email, '@', true ) ?: 'kq_user', true );
	if ( '' === $base_login || strlen( $base_login ) < 3 ) {
		$base_login = 'kq_user';
	}
	$username = $base_login;
	$suffix   = 1;
	while ( username_exists( $username ) && $suffix < 500 ) {
		$username = $base_login . '_' . $suffix;
		++$suffix;
	}
	if ( username_exists( $username ) ) {
		$username = 'kq_' . wp_generate_password( 8, false, false );
	}

	$uid = wp_create_user( $username, $password, $email );
	if ( is_wp_error( $uid ) || ! is_int( $uid ) || $uid <= 0 ) {
		return new WP_REST_Response( array( 'error' => 'خطا در ایجاد حساب کاربری. لطفاً اطلاعات را بررسی و مجدداً تلاش کنید.' ), 500 );
	}

	if ( function_exists( 'wp_update_user' ) ) {
		wp_update_user(
			array(
				'ID'           => $uid,
				'display_name' => $name,
				'first_name'   => $name,
				'role'         => 'subscriber',
			)
		);
	}
	if ( '' !== $mobile ) {
		update_user_meta( $uid, 'kojaqom_mobile', $mobile );
	}

	$wp_user = get_userdata( $uid );
	wp_set_current_user( $uid );
	wp_set_auth_cookie( $uid, false );
	if ( $wp_user instanceof WP_User ) {
		do_action( 'wp_login', $wp_user->user_login, $wp_user );
	}

	if ( function_exists( 'kojaqom_log_system_event' ) ) {
		kojaqom_log_system_event(
			array(
				'log_type'  => 'audit',
				'event_key' => 'auth.citizen_registered',
				'status'    => 'ok',
				'actor_id'  => $uid,
				'recipient' => $email,
				'summary'   => sprintf( 'ثبت‌نام کاربر عادی جدید (%s).', $name ),
			)
		);
	}

	$default_redirect = kojaqom_get_page_url( 'account', 'my-account' );
	$raw_redirect     = trim( (string) $request->get_param( 'redirect_to' ) );
	$redirect         = '' !== $raw_redirect && function_exists( 'wp_validate_redirect' )
		? wp_validate_redirect( esc_url_raw( $raw_redirect ), $default_redirect )
		: $default_redirect;

	$payload = array(
		'ok'       => true,
		'user_id'  => $uid,
		'message'  => 'حساب کاربری شما با موفقیت ایجاد شد. در حال ورود...',
		'redirect' => $redirect,
	);
	if ( ! empty( $request->get_param( 'issue_jwt' ) ) && function_exists( 'kojaqom_jwt_is_enabled' ) && kojaqom_jwt_is_enabled() && function_exists( 'kojaqom_jwt_issue_token_pair' ) && $wp_user instanceof WP_User ) {
		$payload['jwt'] = kojaqom_jwt_issue_token_pair( $wp_user );
	}

	return new WP_REST_Response( $payload, 201 );
}

/**
 * POST /kojaqom/v1/account/profile
 * Allows a logged-in user to update their display name and optionally change their password.
 */
function kojaqom_rest_account_update_profile( WP_REST_Request $request ): WP_REST_Response {
	$uid = get_current_user_id();
	if ( $uid <= 0 ) {
		return new WP_REST_Response( array( 'error' => 'ابتدا وارد حساب کاربری خود شوید.' ), 401 );
	}
	if ( ! kojaqom_check_rate_limit( 'acct_profile_' . $uid, 15, 3600 ) ) {
		return new WP_REST_Response( array( 'error' => 'تعداد درخواست‌های ویرایش پروفایل بیش از حد مجاز است.' ), 429 );
	}

	$user = get_userdata( $uid );
	if ( ! $user ) {
		return new WP_REST_Response( array( 'error' => 'حساب کاربری یافت نشد.' ), 404 );
	}

	$display_name = mb_substr( sanitize_text_field( (string) $request->get_param( 'display_name' ) ), 0, 100 );
	$curr_pass    = (string) $request->get_param( 'current_password' );
	$new_pass     = (string) $request->get_param( 'new_password' );

	if ( '' === $display_name || mb_strlen( $display_name ) < 2 ) {
		return new WP_REST_Response( array( 'error' => 'نام نمایشی باید حداقل ۲ کاراکتر باشد.' ), 400 );
	}

	$update_args = array(
		'ID'           => $uid,
		'display_name' => $display_name,
		'first_name'   => $display_name,
	);
	$changed_pw  = false;
	if ( '' !== $new_pass ) {
		if ( strlen( $new_pass ) < 8 || strlen( $new_pass ) > 128 ) {
			return new WP_REST_Response( array( 'error' => 'رمز عبور جدید باید حداقل ۸ کاراکتر باشد.' ), 400 );
		}
		if ( '' === $curr_pass || ! wp_check_password( $curr_pass, (string) $user->user_pass, $uid ) ) {
			return new WP_REST_Response( array( 'error' => 'رمز عبور فعلی واردشده صحیح نیست.' ), 403 );
		}
		$update_args['user_pass'] = $new_pass;
		$changed_pw               = true;
	}

	if ( function_exists( 'wp_update_user' ) ) {
		$res = wp_update_user( $update_args );
		if ( is_wp_error( $res ) ) {
			return new WP_REST_Response( array( 'error' => 'ذخیره تغییرات با خطا مواجه شد.' ), 500 );
		}
	}

	if ( $changed_pw ) {
		if ( function_exists( 'kojaqom_jwt_bump_user_version' ) ) {
			kojaqom_jwt_bump_user_version( $uid );
		}
		wp_set_auth_cookie( $uid, false );
		if ( function_exists( 'kojaqom_log_system_event' ) ) {
			kojaqom_log_system_event(
				array(
					'log_type'  => 'audit',
					'event_key' => 'auth.password_changed',
					'status'    => 'ok',
					'actor_id'  => $uid,
					'summary'   => 'تغییر رمز عبور توسط کاربر در صفحه حساب کاربری.',
				)
			);
		}
	}

	return new WP_REST_Response(
		array(
			'ok'      => true,
			'message' => $changed_pw ? 'مشخصات و رمز عبور جدید با موفقیت ذخیره شدند.' : 'مشخصات حساب کاربری با موفقیت بروزرسانی شد.',
		),
		200
	);
}

/**
 * POST /kojaqom/v1/account/mobile-verify
 * Links/updates the user's mobile number with cross-table uniqueness check (`owners.phone` + `usermeta.kojaqom_mobile`)
 * and mandatory 2-step SMS OTP ownership verification whenever an SMS provider is active.
 */
function kojaqom_rest_account_mobile_verify( WP_REST_Request $request ): WP_REST_Response {
	$uid = get_current_user_id();
	if ( $uid <= 0 ) {
		return new WP_REST_Response( array( 'error' => 'ابتدا وارد حساب کاربری خود شوید.' ), 401 );
	}
	if ( ! kojaqom_check_rate_limit( 'acct_mob_' . $uid, 10, 600 ) ) {
		return new WP_REST_Response( array( 'error' => 'تعداد درخواست‌های ثبت موبایل بیش از حد مجاز است. لطفاً کمی بعد تلاش کنید.' ), 429 );
	}

	$action = sanitize_key( (string) $request->get_param( 'action' ) ) ?: 'save';
	$mobile = function_exists( 'kojaqom_normalize_iran_mobile' )
		? kojaqom_normalize_iran_mobile( (string) $request->get_param( 'phone' ) )
		: '';
	if ( '' === $mobile ) {
		return new WP_REST_Response( array( 'error' => 'شماره موبایل معتبر وارد کنید (مثال: 09123456789).' ), 400 );
	}

	if ( function_exists( 'kojaqom_is_mobile_taken_by_other' ) && kojaqom_is_mobile_taken_by_other( $mobile, $uid ) ) {
		return new WP_REST_Response( array( 'error' => 'این شماره موبایل قبلاً به حساب دیگری متصل شده است.' ), 409 );
	}

	$sms_ready = function_exists( 'kojaqom_is_sms_ready' ) && kojaqom_is_sms_ready() && function_exists( 'kojaqom_send_sms' );
	$tkey      = 'kq_mobv_' . md5( $uid . '|' . $mobile );

	if ( $sms_ready ) {
		if ( 'send' === $action || 'save' === $action ) {
			if ( ! kojaqom_check_rate_limit( 'acct_mob_send_' . $uid, 3, 600 ) ) {
				return new WP_REST_Response( array( 'error' => 'کد تایید اخیراً ارسال شده است. لطفاً چند دقیقه صبر کنید.' ), 429 );
			}
			$code = (string) random_int( 100000, 999999 );
			set_transient(
				$tkey,
				array(
					'hash'     => wp_hash_password( $code ),
					'attempts' => 0,
				),
				5 * MINUTE_IN_SECONDS
			);
			$sent = kojaqom_send_sms(
				$mobile,
				sprintf( 'کد تایید شماره موبایل شما در کجاقم: %s (اعتبار ۵ دقیقه)', $code ),
				array(
					'event'  => 'auth.otp',
					'tokens' => array( $code ),
				)
			);
			if ( ! is_array( $sent ) || empty( $sent['ok'] ) ) {
				delete_transient( $tkey );
				return new WP_REST_Response( array( 'error' => 'ارسال پیامک تایید با خطا مواجه شد. لطفاً لحظاتی دیگر تلاش کنید.' ), 500 );
			}
			return new WP_REST_Response(
				array(
					'ok'        => true,
					'needs_otp' => true,
					'message'   => 'کد تایید ۶ رقمی به شماره موبایل جدید پیامک شد. لطفاً کد را وارد کنید.',
				),
				200
			);
		}

		if ( 'confirm' === $action ) {
			$code = preg_replace( '/[^0-9]/', '', strtr( (string) $request->get_param( 'code' ), array( '۰' => '0', '۱' => '1', '۲' => '2', '۳' => '3', '۴' => '4', '۵' => '5', '۶' => '6', '۷' => '7', '۸' => '8', '۹' => '9' ) ) );
			$data = get_transient( $tkey );
			if ( 6 !== strlen( $code ) || ! is_array( $data ) || empty( $data['hash'] ) ) {
				return new WP_REST_Response( array( 'error' => 'کد تایید نامعتبر یا منقضی است. لطفاً کد جدید درخواست کنید.' ), 400 );
			}
			$attempts = (int) ( $data['attempts'] ?? 0 );
			if ( $attempts >= 5 ) {
				delete_transient( $tkey );
				return new WP_REST_Response( array( 'error' => 'تعداد تلاش‌های اشتباه به سقف رسید. لطفاً مجدداً کد درخواست کنید.' ), 429 );
			}
			if ( ! wp_check_password( $code, (string) $data['hash'] ) ) {
				$data['attempts'] = $attempts + 1;
				set_transient( $tkey, $data, 5 * MINUTE_IN_SECONDS );
				return new WP_REST_Response( array( 'error' => 'کد تایید واردشده صحیح نیست.' ), 401 );
			}
			delete_transient( $tkey );
			update_user_meta( $uid, 'kojaqom_mobile', $mobile );
			return new WP_REST_Response(
				array(
					'ok'       => true,
					'verified' => true,
					'mobile'   => $mobile,
					'message'  => 'شماره موبایل شما با موفقیت تایید و به حساب کاربری متصل شد.',
				),
				200
			);
		}

		return new WP_REST_Response( array( 'error' => 'عملیات درخواستی نامعتبر است.' ), 400 );
	}

	// SMS provider not active: save directly after cross-table uniqueness verification.
	update_user_meta( $uid, 'kojaqom_mobile', $mobile );
	return new WP_REST_Response(
		array(
			'ok'       => true,
			'verified' => false,
			'mobile'   => $mobile,
			'message'  => 'شماره موبایل با موفقیت ذخیره شد.',
		),
		200
	);
}
