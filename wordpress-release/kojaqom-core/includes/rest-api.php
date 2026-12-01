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
	global $wpdb;
	$t = kojaqom_get_tables();

	$q            = mb_substr( sanitize_text_field( (string) $request->get_param( 'q' ) ), 0, 120 );
	$cat          = sanitize_title( (string) $request->get_param( 'category' ) );
	$neighborhood = sanitize_title( (string) $request->get_param( 'neighborhood' ) );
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
		// SQL viewport bounding-box filter against indexed `place_geo(lat, lng)`.
		$bbox_ids = $wpdb->get_col(
			$wpdb->prepare(
				"SELECT place_id FROM {$t['place_geo']} WHERE lat BETWEEN %f AND %f AND lng BETWEEN %f AND %f ORDER BY is_promoted DESC, rating DESC LIMIT 500",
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

	if ( $featured ) {
		$args['meta_query'] = array(
			array(
				'key'   => '_kojaqom_is_featured',
				'value' => '1',
			),
		);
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

		$items[] = array(
			'id'             => $p->ID,
			'title'          => get_the_title( $p ),
			'url'            => get_permalink( $p ),
			'excerpt'        => wp_strip_all_tags( get_the_excerpt( $p ) ),
			'image'          => $img,
			'lat'            => $p_lat,
			'lng'            => $p_lng,
			'rating'         => $rating_val,
			'comments_count' => $comments_count,
			'open_now'       => $is_open,
			'is_featured'    => (bool) get_post_meta( $p->ID, '_kojaqom_is_featured', true ),
			'is_promoted'    => (bool) get_post_meta( $p->ID, '_kojaqom_is_promoted', true ),
			'address'        => (string) get_post_meta( $p->ID, '_kojaqom_address', true ),
			'phone'          => (string) get_post_meta( $p->ID, '_kojaqom_phone', true ),
			'category'       => is_array( $cats ) && ! empty( $cats ) ? $cats[0] : '',
			'neighborhood'   => is_array( $hoods ) && ! empty( $hoods ) ? $hoods[0] : '',
			'distance_km'    => $distance_km,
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
	$place_id = absint( $request['id'] );
	$lat      = (float) get_post_meta( $place_id, '_kojaqom_lat', true );
	$lng      = (float) get_post_meta( $place_id, '_kojaqom_lng', true );

	if ( ! $lat || ! $lng ) {
		return new WP_REST_Response( array( 'items' => array() ), 200 );
	}

	$t    = kojaqom_get_tables();
	$rows = $wpdb->get_results(
		$wpdb->prepare(
			"SELECT g.place_id, g.lat, g.lng, g.rating,
			 (6371 * ACOS(LEAST(1.0, COS(RADIANS(%f)) * COS(RADIANS(g.lat)) * COS(RADIANS(g.lng) - RADIANS(%f)) + SIN(RADIANS(%f)) * SIN(RADIANS(g.lat))))) AS distance_km
			 FROM {$t['place_geo']} g
			 INNER JOIN {$wpdb->posts} p ON p.ID = g.place_id
			 WHERE p.post_status = 'publish' AND p.post_type = 'kojaqom_place' AND g.place_id != %d
			 ORDER BY distance_km ASC
			 LIMIT 4",
			$lat,
			$lng,
			$lat,
			$place_id
		)
	);

	$items = array();
	foreach ( (array) $rows as $row ) {
		$pid     = (int) $row->place_id;
		$items[] = array(
			'id'          => $pid,
			'title'       => get_the_title( $pid ),
			'url'         => get_permalink( $pid ),
			'rating'      => (float) $row->rating,
			'distance_km' => round( (float) $row->distance_km, 2 ),
		);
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

	// Deduplicate repeated views/clicks per IP + place + metric to protect campaign ROI metrics.
	$ip       = kojaqom_get_client_ip();
	$dedup_k  = 'kq_trk_' . md5( $ip . '|' . $place_id . '|' . $metric );
	$cooldown = ( 'view' === $metric ) ? 600 : 120;
	if ( get_transient( $dedup_k ) ) {
		return new WP_REST_Response( array( 'ok' => true, 'dedup' => true ), 200 );
	}
	set_transient( $dedup_k, 1, $cooldown );

	$t   = kojaqom_get_tables();
	$col = $column_map[ $metric ];

	$exists = $wpdb->get_var( $wpdb->prepare( "SELECT place_id FROM {$t['place_geo']} WHERE place_id = %d", $place_id ) );
	if ( ! $exists ) {
		kojaqom_sync_place_geo_row( $place_id );
	}

	// Column name comes strictly from static allowlist `$column_map`.
	// phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
	$wpdb->query( $wpdb->prepare( "UPDATE {$t['place_geo']} SET `{$col}` = `{$col}` + 1 WHERE place_id = %d", $place_id ) );

	// Sync active VIP campaign impressions/clicks for real ROI tracking.
	if ( 'view' === $metric ) {
		$wpdb->query(
			$wpdb->prepare(
				"UPDATE {$t['campaigns']} SET impressions = impressions + 1 WHERE place_id = %d AND status = 'active'",
				$place_id
			)
		);
	} elseif ( in_array( $metric, array( 'phone', 'map', 'social' ), true ) ) {
		$wpdb->query(
			$wpdb->prepare(
				"UPDATE {$t['campaigns']} SET clicks = clicks + 1 WHERE place_id = %d AND status = 'active'",
				$place_id
			)
		);
	}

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

	$business_name = mb_substr( sanitize_text_field( (string) $request->get_param( 'business_name' ) ), 0, 180 );
	$owner_name    = mb_substr( sanitize_text_field( (string) $request->get_param( 'owner_name' ) ), 0, 180 );
	$phone         = mb_substr( sanitize_text_field( (string) $request->get_param( 'phone' ) ), 0, 36 );
	$address       = mb_substr( sanitize_textarea_field( (string) $request->get_param( 'address' ) ), 0, 500 );
	$description   = mb_substr( sanitize_textarea_field( (string) $request->get_param( 'description' ) ), 0, 2500 );
	$category      = sanitize_title( (string) $request->get_param( 'category' ) );
	$neighborhood  = sanitize_title( (string) $request->get_param( 'neighborhood' ) );
	$place_type    = sanitize_key( (string) $request->get_param( 'place_type' ) );
	$requested_pl  = sanitize_key( (string) $request->get_param( 'requested_plan' ) );
	$raw_lat       = is_numeric( $request->get_param( 'lat' ) ) ? (float) $request->get_param( 'lat' ) : 34.6416;
	$raw_lng       = is_numeric( $request->get_param( 'lng' ) ) ? (float) $request->get_param( 'lng' ) : 50.8789;
	$lat           = ( $raw_lat >= -90.0 && $raw_lat <= 90.0 && 0.0 !== $raw_lat ) ? $raw_lat : 34.6416;
	$lng           = ( $raw_lng >= -180.0 && $raw_lng <= 180.0 && 0.0 !== $raw_lng ) ? $raw_lng : 50.8789;

	if ( '' === $business_name || '' === $phone || '' === $owner_name ) {
		return new WP_REST_Response( array( 'error' => 'لطفاً نام مکان، نام مالک و شماره تماس را تکمیل کنید.' ), 400 );
	}

	if ( ! in_array( $place_type, array( 'landmark', 'business', 'service' ), true ) ) {
		$place_type = 'business';
	}

	if ( in_array( $requested_pl, array( 'featured', 'vip' ), true ) ) {
		$plan_note   = 'پکیج درخواستی: ' . kojaqom_label( 'plan', $requested_pl );
		$description = '' !== $description ? $plan_note . "\n" . $description : $plan_note;
	}

	$priority_score = 'vip' === $requested_pl ? 90 : ( 'featured' === $requested_pl ? 80 : 70 );

	global $wpdb;
	$t = kojaqom_get_tables();

	$inserted = $wpdb->insert(
		$t['leads'],
		array(
			'business_name'     => $business_name,
			'place_type'        => $place_type,
			'category_slug'     => $category,
			'neighborhood_slug' => $neighborhood,
			'phone'             => $phone,
			'owner_name'        => $owner_name,
			'address'           => $address,
			'description'       => $description,
			'lat'               => $lat,
			'lng'               => $lng,
			'status'            => 'pending',
			'crm_stage'         => 'new_lead',
			'source'            => in_array( $requested_pl, array( 'featured', 'vip' ), true ) ? 'ads_' . $requested_pl : 'website_form',
			'priority_score'    => $priority_score,
			'created_at'        => current_time( 'mysql' ),
			'updated_at'        => current_time( 'mysql' ),
		),
		array( '%s', '%s', '%s', '%s', '%s', '%s', '%s', '%s', '%f', '%f', '%s', '%s', '%s', '%d', '%s', '%s' )
	);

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
	if ( '' === $details ) {
		return new WP_REST_Response( array( 'error' => 'لطفاً توضیحات گزارش را وارد کنید.' ), 400 );
	}

	global $wpdb;
	$t = kojaqom_get_tables();

	$owner_id = (int) get_post_meta( $place_id, '_kojaqom_owner_id', true );
	$subject  = mb_substr( 'گزارش اصلاح اطلاعات: ' . get_the_title( $place_id ) . ( $reason ? ' (' . $reason . ')' : '' ), 0, 185 );

	$wpdb->insert(
		$t['tickets'],
		array(
			'owner_id'   => $owner_id,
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
			'sender_role' => 'owner',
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
	$owner    = kojaqom_get_owner_by_wp_user( get_current_user_id() );
	$is_admin = current_user_can( 'kojaqom_manage_owners' );
	if ( ! $is_admin && ! kojaqom_is_owner_portal_active( $owner ) ) {
		return new WP_REST_Response( array( 'error' => 'دسترسی پنل کسب‌وکار شما فعال نیست. با پشتیبانی تماس بگیرید.' ), 403 );
	}

	$owner_id = $owner ? (int) $owner->id : absint( $request->get_param( 'owner_id' ) );
	if ( $owner_id <= 0 ) {
		return new WP_REST_Response( array( 'error' => 'برای ثبت شعبه ابتدا باید یک پرونده صاحب کسب‌وکار به حساب شما متصل باشد.' ), 400 );
	}

	$place_id = absint( $request->get_param( 'place_id' ) );
	if ( ! $is_admin && $place_id > 0 && ! kojaqom_owner_owns_place( $owner_id, $place_id ) ) {
		return new WP_REST_Response( array( 'error' => 'مکان انتخابی متعلق به حساب شما نیست.' ), 403 );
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
	$owner    = kojaqom_get_owner_by_wp_user( get_current_user_id() );
	$is_admin = current_user_can( 'kojaqom_manage_tickets' );
	if ( ! $is_admin && ! kojaqom_is_owner_portal_active( $owner ) ) {
		return new WP_REST_Response( array( 'error' => 'دسترسی پنل کسب‌وکار شما فعال نیست. با پشتیبانی تماس بگیرید.' ), 403 );
	}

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

	if ( ! in_array( $category, array( 'content_edit', 'billing', 'technical', 'event_request' ), true ) ) {
		$category = 'content_edit';
	}
	if ( ! in_array( $priority, array( 'normal', 'urgent' ), true ) ) {
		$priority = 'normal';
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

	if ( ! $is_admin && ( ! kojaqom_is_owner_portal_active( $owner ) || (int) $ticket->owner_id !== (int) $owner->id ) ) {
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
 * POST /kojaqom/v1/portal/reviews/{id}/reply
 */
function kojaqom_rest_portal_reply_review( WP_REST_Request $request ): WP_REST_Response {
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

	$result = kojaqom_initiate_plan_payment( (int) $owner->id, $place_id, $plan_type, $gateway );
	return new WP_REST_Response( $result, ! empty( $result['ok'] ) ? 200 : 400 );
}

/**
 * POST /kojaqom/v1/portal/places/{id}
 * Allows verified active business owners to directly update basic contact/social info of their own place.
 */
function kojaqom_rest_portal_update_place( WP_REST_Request $request ): WP_REST_Response {
	$place_id = absint( $request['id'] );
	if ( $place_id <= 0 || 'kojaqom_place' !== get_post_type( $place_id ) ) {
		return new WP_REST_Response( array( 'error' => 'مکان یافت نشد.' ), 404 );
	}

	$owner    = kojaqom_get_owner_by_wp_user( get_current_user_id() );
	$is_admin = current_user_can( 'edit_post', $place_id ) || current_user_can( 'kojaqom_manage_owners' );
	if ( ! $is_admin && ( ! kojaqom_is_owner_portal_active( $owner ) || ! kojaqom_owner_owns_place( (int) $owner->id, $place_id ) ) ) {
		return new WP_REST_Response( array( 'error' => 'شما مجاز به ویرایش این مکان نیستید.' ), 403 );
	}

	$phone     = mb_substr( sanitize_text_field( (string) $request->get_param( 'phone' ) ), 0, 36 );
	$address   = mb_substr( sanitize_textarea_field( (string) $request->get_param( 'address' ) ), 0, 500 );
	$website   = esc_url_raw( (string) $request->get_param( 'website' ), array( 'http', 'https' ) );
	$instagram = mb_substr( sanitize_text_field( (string) $request->get_param( 'instagram' ) ), 0, 100 );
	$eitaa     = mb_substr( sanitize_text_field( (string) $request->get_param( 'eitaa' ) ), 0, 100 );
	$telegram  = mb_substr( sanitize_text_field( (string) $request->get_param( 'telegram' ) ), 0, 100 );
	$whatsapp  = mb_substr( sanitize_text_field( (string) $request->get_param( 'whatsapp' ) ), 0, 40 );
	$excerpt   = mb_substr( sanitize_textarea_field( (string) $request->get_param( 'excerpt' ) ), 0, 500 );

	update_post_meta( $place_id, '_kojaqom_phone', $phone );
	update_post_meta( $place_id, '_kojaqom_address', $address );
	update_post_meta( $place_id, '_kojaqom_website', $website );
	update_post_meta( $place_id, '_kojaqom_instagram', $instagram );
	update_post_meta( $place_id, '_kojaqom_eitaa', $eitaa );
	update_post_meta( $place_id, '_kojaqom_telegram', $telegram );
	update_post_meta( $place_id, '_kojaqom_whatsapp', $whatsapp );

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

	return new WP_REST_Response(
		array(
			'ok'      => true,
			'message' => 'اطلاعات مکان با موفقیت بروزرسانی شد.',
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

	$target = sanitize_key( (string) $request->get_param( 'target' ) );
	if ( 'gallery' === $target ) {
		$existing_raw = (string) get_post_meta( $place_id, '_kojaqom_gallery_ids', true );
		$ids_check    = array_values( array_unique( array_filter( array_map( 'absint', explode( ',', $existing_raw ) ) ) ) );
		if ( count( $ids_check ) >= 8 ) {
			return new WP_REST_Response( array( 'error' => 'سقف ۸ تصویر در گالری مکان تکمیل شده است. ابتدا یکی از تصاویر فعلی را حذف کنید.' ), 400 );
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
		update_post_meta( $place_id, '_kojaqom_gallery_ids', implode( ',', array_slice( $ids, 0, 8 ) ) );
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
 * Allows verified active owners (or authorized staff) to remove a gallery image from their place.
 */
function kojaqom_rest_portal_delete_place_media( WP_REST_Request $request ): WP_REST_Response {
	if ( ! kojaqom_check_rate_limit( 'media_delete_' . get_current_user_id(), 30, 3600 ) ) {
		return new WP_REST_Response( array( 'error' => 'تعداد درخواست‌های حذف بیش از حد مجاز است.' ), 429 );
	}

	$place_id = absint( $request['id'] );
	$att_id   = absint( $request->get_param( 'attachment_id' ) );
	if ( $place_id <= 0 || 'kojaqom_place' !== get_post_type( $place_id ) || $att_id <= 0 ) {
		return new WP_REST_Response( array( 'error' => 'مکان یا شناسه تصویر نامعتبر است.' ), 400 );
	}

	$owner    = kojaqom_get_owner_by_wp_user( get_current_user_id() );
	$is_admin = current_user_can( 'edit_post', $place_id ) || current_user_can( 'kojaqom_manage_owners' );
	if ( ! $is_admin && ( ! kojaqom_is_owner_portal_active( $owner ) || ! kojaqom_owner_owns_place( (int) $owner->id, $place_id ) ) ) {
		return new WP_REST_Response( array( 'error' => 'شما مجاز به حذف تصویر این مکان نیستید.' ), 403 );
	}

	$existing_raw = (string) get_post_meta( $place_id, '_kojaqom_gallery_ids', true );
	$ids          = array_values( array_unique( array_filter( array_map( 'absint', explode( ',', $existing_raw ) ) ) ) );
	if ( ! in_array( $att_id, $ids, true ) ) {
		return new WP_REST_Response( array( 'error' => 'این تصویر در گالری مکان یافت نشد.' ), 404 );
	}

	$remaining = array_values( array_diff( $ids, array( $att_id ) ) );
	update_post_meta( $place_id, '_kojaqom_gallery_ids', implode( ',', $remaining ) );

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
		$owner = kojaqom_get_owner_by_wp_user( $uid );
		if ( ! $owner || ! kojaqom_is_owner_portal_active( $owner ) ) {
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

	$redirect = 'account' === $context
		? kojaqom_get_page_url( 'account', 'my-account' )
		: kojaqom_get_page_url( 'business_portal', 'business-portal' );

	return new WP_REST_Response(
		array(
			'ok'       => true,
			'message'  => 'ورود با موفقیت انجام شد. در حال انتقال...',
			'redirect' => $redirect,
		),
		200
	);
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
