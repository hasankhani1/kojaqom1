<?php
/**
 * Custom Post Types (Place, Event, Article) and Taxonomies (Category, Neighborhood, Amenity).
 *
 * @package KojaQomCore
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Register CPTs and taxonomies.
 */
function kojaqom_core_register_cpts_and_taxonomies(): void {
	// 1. Place CPT.
	register_post_type(
		'kojaqom_place',
		array(
			'labels'       => array(
				'name'               => 'مکان‌ها و کسب‌وکارها',
				'singular_name'      => 'مکان',
				'add_new'            => 'افزودن مکان جدید',
				'add_new_item'       => 'افزودن مکان جدید به قم',
				'edit_item'          => 'ویرایش اطلاعات مکان',
				'new_item'           => 'مکان جدید',
				'view_item'          => 'مشاهده مکان',
				'search_items'       => 'جستجو در مکان‌ها',
				'not_found'          => 'مکانی یافت نشد.',
				'menu_name'          => 'مکان‌های قم',
			),
			'public'       => true,
			'has_archive'  => 'places',
			'rewrite'      => array( 'slug' => 'place', 'with_front' => false ),
			'show_in_rest' => true,
			'menu_icon'    => 'dashicons-location-alt',
			'supports'     => array( 'title', 'editor', 'excerpt', 'thumbnail', 'comments', 'author' ),
		)
	);

	// 2. Event CPT.
	register_post_type(
		'kojaqom_event',
		array(
			'labels'       => array(
				'name'          => 'رویدادهای قم',
				'singular_name' => 'رویداد',
				'add_new'       => 'افزودن رویداد',
				'add_new_item'  => 'افزودن رویداد شهری جدید',
				'edit_item'     => 'ویرایش رویداد',
				'view_item'     => 'مشاهده رویداد',
				'search_items'  => 'جستجو در رویدادها',
				'menu_name'     => 'رویدادها',
			),
			'public'       => true,
			'has_archive'  => 'events',
			'rewrite'      => array( 'slug' => 'event', 'with_front' => false ),
			'show_in_rest' => true,
			'menu_icon'    => 'dashicons-calendar-alt',
			'supports'     => array( 'title', 'editor', 'excerpt', 'thumbnail' ),
		)
	);

	// 3. Article / City Guide CPT.
	register_post_type(
		'kojaqom_article',
		array(
			'labels'       => array(
				'name'          => 'راهنماها و مقالات قم',
				'singular_name' => 'مقاله راهنما',
				'add_new'       => 'افزودن راهنما',
				'add_new_item'  => 'نگارش راهنمای شهری جدید',
				'edit_item'     => 'ویرایش مقاله',
				'view_item'     => 'مطالعه مقاله',
				'search_items'  => 'جستجو در راهنماها',
				'menu_name'     => 'مجله و راهنما',
			),
			'public'       => true,
			'has_archive'  => 'guides',
			'rewrite'      => array( 'slug' => 'guide', 'with_front' => false ),
			'show_in_rest' => true,
			'menu_icon'    => 'dashicons-book-alt',
			'supports'     => array( 'title', 'editor', 'excerpt', 'thumbnail', 'author' ),
		)
	);

	// 4. Curated Qom Collections / Lists CPT.
	register_post_type(
		'kojaqom_collection',
		array(
			'labels'       => array(
				'name'          => 'کالکشن‌ها و لیست‌های قم',
				'singular_name' => 'کالکشن موضوعی',
				'add_new'       => 'افزودن کالکشن جدید',
				'add_new_item'  => 'ساخت کالکشن و راهنمای موضوعی قم',
				'edit_item'     => 'ویرایش کالکشن',
				'view_item'     => 'مشاهده کالکشن',
				'search_items'  => 'جستجو در کالکشن‌ها',
				'not_found'     => 'کالکشنی یافت نشد.',
				'menu_name'     => 'کالکشن‌های قم',
			),
			'public'       => true,
			'has_archive'  => 'collections',
			'rewrite'      => array( 'slug' => 'collection', 'with_front' => false ),
			'show_in_rest' => true,
			'menu_icon'    => 'dashicons-screenoptions',
			'supports'     => array( 'title', 'editor', 'excerpt', 'thumbnail', 'author' ),
		)
	);

	// Taxonomies.
	register_taxonomy(
		'place_category',
		array( 'kojaqom_place' ),
		array(
			'labels'       => array(
				'name'          => 'دسته‌بندی مکان‌ها',
				'singular_name' => 'دسته‌بندی',
				'add_new_item'  => 'افزودن دسته‌بندی جدید',
			),
			'hierarchical' => true,
			'public'       => true,
			'show_in_rest' => true,
			'rewrite'      => array( 'slug' => 'category-place', 'with_front' => false ),
		)
	);

	register_taxonomy(
		'place_neighborhood',
		array( 'kojaqom_place', 'kojaqom_event', 'kojaqom_article', 'kojaqom_collection' ),
		array(
			'labels'       => array(
				'name'          => 'محله‌های قم',
				'singular_name' => 'محله',
				'add_new_item'  => 'افزودن محله جدید',
			),
			'hierarchical' => false,
			'public'       => true,
			'show_in_rest' => true,
			'rewrite'      => array( 'slug' => 'neighborhood', 'with_front' => false ),
		)
	);

	register_taxonomy(
		'place_amenity',
		array( 'kojaqom_place' ),
		array(
			'labels'       => array(
				'name'          => 'امکانات و ویژگی‌ها',
				'singular_name' => 'امکانات',
				'add_new_item'  => 'افزودن ویژگی جدید',
			),
			'hierarchical' => false,
			'public'       => true,
			'show_in_rest' => true,
			'rewrite'      => array( 'slug' => 'amenity', 'with_front' => false ),
		)
	);
}
add_action( 'init', 'kojaqom_core_register_cpts_and_taxonomies' );

/**
 * Dynamic filtering for Explore archive (`kojaqom_place`) and taxonomy archives.
 */
add_action(
	'pre_get_posts',
	static function ( WP_Query $query ): void {
		if ( is_admin() ) {
			return;
		}

		// Hide blocked, display-page-blocked, and temporarily hidden businesses from all public archives, search, RSS feeds, homepage grids, and listings.
		if ( ! $query->is_singular( 'kojaqom_place' ) && function_exists( 'kojaqom_get_hidden_or_blocked_place_ids' ) ) {
			$pt           = $query->get( 'post_type' );
			$is_place_qry = ( 'kojaqom_place' === $pt )
				|| ( is_array( $pt ) && in_array( 'kojaqom_place', $pt, true ) )
				|| $query->is_post_type_archive( 'kojaqom_place' )
				|| $query->is_tax( array( 'place_category', 'place_neighborhood', 'place_amenity' ) )
				|| $query->is_search()
				|| $query->is_feed();
			if ( $is_place_qry ) {
				$blocked_ids = kojaqom_get_hidden_or_blocked_place_ids();
				if ( ! empty( $blocked_ids ) ) {
					$existing_in = $query->get( 'post__in' );
					if ( is_array( $existing_in ) && ! empty( $existing_in ) ) {
						$filtered_in = array_values( array_diff( array_map( 'intval', $existing_in ), $blocked_ids ) );
						$query->set( 'post__in', ! empty( $filtered_in ) ? $filtered_in : array( 0 ) );
					} else {
						$existing_not_in = $query->get( 'post__not_in' );
						$existing_not_in = is_array( $existing_not_in ) ? array_map( 'intval', $existing_not_in ) : array();
						$query->set( 'post__not_in', array_values( array_unique( array_merge( $existing_not_in, $blocked_ids ) ) ) );
					}
				}
			}
		}

		if ( ! $query->is_main_query() ) {
			return;
		}

		if ( $query->is_post_type_archive( 'kojaqom_event' ) ) {
			$ev_status = isset( $_GET['event_status'] ) ? sanitize_key( wp_unslash( $_GET['event_status'] ) ) : '';
			$ev_meta   = array(
				'kq_ev_date' => array(
					'relation'    => 'OR',
					'kq_ed_val'   => array(
						'key'     => '_kojaqom_event_date',
						'compare' => 'EXISTS',
					),
					'kq_ed_nil'   => array(
						'key'     => '_kojaqom_event_date',
						'compare' => 'NOT EXISTS',
					),
				),
			);
			if ( in_array( $ev_status, array( 'upcoming', 'ongoing', 'ended' ), true ) ) {
				$ev_meta['relation'] = 'AND';
				$ev_meta[]           = array(
					'key'   => '_kojaqom_event_status',
					'value' => $ev_status,
				);
			}
			$query->set( 'meta_query', $ev_meta );
			$query->set( 'orderby', array( 'kq_ed_val' => 'DESC', 'date' => 'DESC' ) );
			$query->set( 'posts_per_page', 12 );
			return;
		}

		if ( $query->is_post_type_archive( 'kojaqom_collection' ) ) {
			$c_scope = isset( $_GET['collection_scope'] ) ? sanitize_key( wp_unslash( $_GET['collection_scope'] ) ) : '';
			if ( in_array( $c_scope, array( 'physical', 'online', 'mixed' ), true ) ) {
				$query->set(
					'meta_query',
					array(
						array(
							'key'   => '_kojaqom_collection_scope',
							'value' => $c_scope,
						),
					)
				);
			}
			$query->set( 'posts_per_page', 12 );
			return;
		}

		if ( ! ( $query->is_post_type_archive( 'kojaqom_place' ) || $query->is_tax( array( 'place_category', 'place_neighborhood', 'place_amenity' ) ) ) ) {
			return;
		}

		$existing_tax  = $query->get( 'tax_query' );
		$tax_query     = is_array( $existing_tax ) ? $existing_tax : array();
		$existing_meta = $query->get( 'meta_query' );
		$meta_query    = is_array( $existing_meta ) ? $existing_meta : array();

		if ( ! empty( $_GET['q'] ) ) {
			$query->set( 's', sanitize_text_field( wp_unslash( $_GET['q'] ) ) );
		}

		// Use dedicated `place_cat` param to avoid collision with WordPress reserved `cat` query var.
		$cat_slug = '';
		if ( ! empty( $_GET['place_cat'] ) ) {
			$cat_slug = sanitize_title( wp_unslash( $_GET['place_cat'] ) );
		} elseif ( ! empty( $_GET['category'] ) ) {
			$cat_slug = sanitize_title( wp_unslash( $_GET['category'] ) );
		}
		if ( '' !== $cat_slug ) {
			$tax_query[] = array(
				'taxonomy' => 'place_category',
				'field'    => 'slug',
				'terms'    => $cat_slug,
			);
		}

		if ( ! empty( $_GET['neighborhood'] ) ) {
			$tax_query[] = array(
				'taxonomy' => 'place_neighborhood',
				'field'    => 'slug',
				'terms'    => sanitize_title( wp_unslash( $_GET['neighborhood'] ) ),
			);
		}

		if ( ! empty( $_GET['amenity'] ) ) {
			$tax_query[] = array(
				'taxonomy' => 'place_amenity',
				'field'    => 'slug',
				'terms'    => sanitize_title( wp_unslash( $_GET['amenity'] ) ),
			);
		}

		$ptype = ! empty( $_GET['place_type'] ) ? sanitize_key( wp_unslash( $_GET['place_type'] ) ) : '';
		if ( in_array( $ptype, array( 'landmark', 'business', 'online_business', 'service' ), true ) ) {
			$meta_query[] = array(
				'key'   => '_kojaqom_place_type',
				'value' => $ptype,
			);
		} elseif ( 'all' !== $ptype && $query->is_post_type_archive( 'kojaqom_place' ) ) {
			// Keep physical Explore archive separate from the dedicated Online Businesses directory by default.
			$meta_query[] = array(
				'relation' => 'OR',
				array(
					'key'     => '_kojaqom_place_type',
					'value'   => 'online_business',
					'compare' => '!=',
				),
				array(
					'key'     => '_kojaqom_place_type',
					'compare' => 'NOT EXISTS',
				),
			);
		}

		if ( ! empty( $_GET['price'] ) ) {
			$price = sanitize_key( wp_unslash( $_GET['price'] ) );
			if ( in_array( $price, array( 'economic', 'moderate', 'upscale', 'luxury' ), true ) ) {
				$meta_query[] = array(
					'key'   => '_kojaqom_price_level',
					'value' => $price,
				);
			}
		}

		if ( ! empty( $_GET['promoted'] ) ) {
			$meta_query[] = array(
				'key'   => '_kojaqom_is_promoted',
				'value' => '1',
			);
		}

		$hidden_for_filters = function_exists( 'kojaqom_get_hidden_or_blocked_place_ids' ) ? kojaqom_get_hidden_or_blocked_place_ids() : array();
		$constrained_ids    = null;

		if ( ! empty( $_GET['has_offer'] ) && function_exists( 'kojaqom_get_tables' ) ) {
			global $wpdb;
			$t_off     = kojaqom_get_tables();
			$offer_ids = array_map(
				'intval',
				(array) $wpdb->get_col(
					$wpdb->prepare(
						"SELECT DISTINCT place_id FROM {$t_off['offers']} WHERE status = 'active' AND (starts_at IS NULL OR starts_at <= %s) AND expires_at >= %s",
						current_time( 'mysql' ),
						current_time( 'mysql' )
					)
				)
			);
			$offer_ids       = array_values( array_diff( $offer_ids, $hidden_for_filters ) );
			$constrained_ids = null === $constrained_ids ? $offer_ids : array_values( array_intersect( $constrained_ids, $offer_ids ) );
		}

		if ( ! empty( $_GET['verified'] ) && function_exists( 'kojaqom_get_tables' ) ) {
			global $wpdb;
			$t_own     = kojaqom_get_tables();
			$v_own_ids = array_map( 'intval', (array) $wpdb->get_col( "SELECT id FROM {$t_own['owners']} WHERE verified = 1 AND is_blocked = 0" ) );
			$v_pids    = array_map(
				'intval',
				(array) $wpdb->get_col(
					"SELECT post_id FROM {$wpdb->postmeta} WHERE meta_key = '_kojaqom_blue_tick' AND meta_value = '1'"
				)
			);
			if ( ! empty( $v_own_ids ) ) {
				$in_own = implode( ',', $v_own_ids );
				// phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
				$own_pids = array_map( 'intval', (array) $wpdb->get_col( "SELECT post_id FROM {$wpdb->postmeta} WHERE meta_key = '_kojaqom_owner_id' AND CAST(meta_value AS UNSIGNED) IN ({$in_own})" ) );
				$v_pids   = array_values( array_unique( array_merge( $v_pids, $own_pids ) ) );
			}
			$v_pids          = array_values( array_diff( $v_pids, $hidden_for_filters ) );
			$constrained_ids = null === $constrained_ids ? $v_pids : array_values( array_intersect( $constrained_ids, $v_pids ) );
		}

		if ( ! empty( $_GET['open_now'] ) && function_exists( 'kojaqom_core_is_place_open_now' ) ) {
			$open_tax_query = $tax_query;
			if ( $query->is_tax( array( 'place_category', 'place_neighborhood', 'place_amenity' ) ) ) {
				$queried_term = $query->get_queried_object();
				if ( $queried_term instanceof WP_Term ) {
					$open_tax_query[] = array(
						'taxonomy' => $queried_term->taxonomy,
						'field'    => 'term_id',
						'terms'    => array( (int) $queried_term->term_id ),
					);
				}
			}
			if ( count( $open_tax_query ) > 1 && empty( $open_tax_query['relation'] ) ) {
				$open_tax_query['relation'] = 'AND';
			}

			$open_args = array(
				'post_type'              => 'kojaqom_place',
				'post_status'            => 'publish',
				'posts_per_page'         => -1,
				'fields'                 => 'ids',
				'no_found_rows'          => true,
				'update_post_term_cache' => false,
				'update_post_meta_cache' => true,
				'post__not_in'           => $hidden_for_filters,
			);
			if ( ! empty( $open_tax_query ) ) {
				$open_args['tax_query'] = $open_tax_query;
			}
			if ( ! empty( $meta_query ) ) {
				$open_args['meta_query'] = $meta_query;
			}

			$all_ids  = get_posts( $open_args );
			$open_ids = array();
			foreach ( $all_ids as $cand_id ) {
				$cid = (int) $cand_id;
				if ( ! in_array( $cid, $hidden_for_filters, true ) && kojaqom_core_is_place_open_now( $cid ) ) {
					$open_ids[] = $cid;
				}
			}
			$constrained_ids = null === $constrained_ids ? $open_ids : array_values( array_intersect( $constrained_ids, $open_ids ) );
		}

		if ( is_array( $constrained_ids ) ) {
			$existing_in = (array) $query->get( 'post__in' );
			if ( ! empty( $existing_in ) ) {
				$constrained_ids = array_values( array_intersect( array_map( 'intval', $existing_in ), $constrained_ids ) );
			}
			$constrained_ids = array_values( array_diff( $constrained_ids, $hidden_for_filters ) );
			$query->set( 'post__in', ! empty( $constrained_ids ) ? $constrained_ids : array( 0 ) );
		}

		if ( ! empty( $tax_query ) ) {
			if ( count( $tax_query ) > 1 && empty( $tax_query['relation'] ) ) {
				$tax_query['relation'] = 'AND';
			}
			$query->set( 'tax_query', $tax_query );
		}

		// Use LEFT-JOIN-compatible EXISTS/NOT EXISTS clauses so places without meta keys are never dropped.
		$sort = ! empty( $_GET['sort'] ) ? sanitize_key( wp_unslash( $_GET['sort'] ) ) : 'featured';
		if ( 'rating' === $sort ) {
			$meta_query['kq_rating_sort'] = array(
				'relation' => 'OR',
				'kq_r_val' => array(
					'key'     => '_kojaqom_rating',
					'compare' => 'EXISTS',
					'type'    => 'DECIMAL(3,2)',
				),
				'kq_r_nil' => array(
					'key'     => '_kojaqom_rating',
					'compare' => 'NOT EXISTS',
				),
			);
			$query->set( 'orderby', array( 'kq_r_val' => 'DESC', 'date' => 'DESC' ) );
		} elseif ( 'newest' === $sort ) {
			$query->set( 'orderby', 'date' );
			$query->set( 'order', 'DESC' );
		} else {
			$meta_query['kq_feat_sort'] = array(
				'relation' => 'OR',
				'kq_f_val' => array(
					'key'     => '_kojaqom_is_featured',
					'compare' => 'EXISTS',
					'type'    => 'NUMERIC',
				),
				'kq_f_nil' => array(
					'key'     => '_kojaqom_is_featured',
					'compare' => 'NOT EXISTS',
				),
			);
			$query->set( 'orderby', array( 'kq_f_val' => 'DESC', 'date' => 'DESC' ) );
		}

		if ( ! empty( $meta_query ) ) {
			if ( count( $meta_query ) > 1 && empty( $meta_query['relation'] ) ) {
				$meta_query['relation'] = 'AND';
			}
			$query->set( 'meta_query', $meta_query );
		}

		$query->set( 'posts_per_page', 12 );
	}
);

/**
 * Clean up orphaned geo rows & end active campaigns when a Place is deleted or trashed.
 */
add_action(
	'before_delete_post',
	static function ( int $post_id ): void {
		if ( 'kojaqom_place' !== get_post_type( $post_id ) || ! function_exists( 'kojaqom_get_tables' ) ) {
			return;
		}
		global $wpdb;
		$t = kojaqom_get_tables();
		$wpdb->delete( $t['place_geo'], array( 'place_id' => $post_id ), array( '%d' ) );
		$wpdb->update(
			$t['campaigns'],
			array( 'status' => 'ended' ),
			array( 'place_id' => $post_id, 'status' => 'active' ),
			array( '%s' ),
			array( '%d', '%s' )
		);
		$wpdb->update(
			$t['offers'],
			array( 'status' => 'expired' ),
			array( 'place_id' => $post_id, 'status' => 'active' ),
			array( '%s' ),
			array( '%d', '%s' )
		);
	}
);

add_action(
	'wp_trash_post',
	static function ( int $post_id ): void {
		if ( 'kojaqom_place' !== get_post_type( $post_id ) || ! function_exists( 'kojaqom_get_tables' ) ) {
			return;
		}
		global $wpdb;
		$t = kojaqom_get_tables();
		$wpdb->update(
			$t['place_geo'],
			array( 'is_promoted' => 0, 'is_featured' => 0 ),
			array( 'place_id' => $post_id ),
			array( '%d', '%d' ),
			array( '%d' )
		);
		$wpdb->update(
			$t['campaigns'],
			array( 'status' => 'paused' ),
			array( 'place_id' => $post_id, 'status' => 'active' ),
			array( '%s' ),
			array( '%d', '%s' )
		);
		$wpdb->update(
			$t['offers'],
			array( 'status' => 'paused' ),
			array( 'place_id' => $post_id, 'status' => 'active' ),
			array( '%s' ),
			array( '%d', '%s' )
		);
	}
);

/**
 * Admin List Table column & 1-click row actions for independent Place Display Page Visibility
 * (Public, Temp Hidden, Page Blocked — completely separate from violation business blocking).
 */
add_filter(
	'manage_kojaqom_place_posts_columns',
	static function ( array $cols ): array {
		$out = array();
		foreach ( $cols as $k => $v ) {
			$out[ $k ] = $v;
			if ( 'title' === $k ) {
				$out['kq_visibility'] = 'وضعیت نمایش عمومی';
			}
		}
		if ( ! isset( $out['kq_visibility'] ) ) {
			$out['kq_visibility'] = 'وضعیت نمایش عمومی';
		}
		return $out;
	}
);

add_action(
	'manage_kojaqom_place_posts_custom_column',
	static function ( string $col, int $post_id ): void {
		if ( 'kq_visibility' !== $col ) {
			return;
		}
		$is_blk = function_exists( 'kojaqom_is_place_blocked' ) && kojaqom_is_place_blocked( $post_id );
		$vis    = function_exists( 'kojaqom_get_place_visibility_status' ) ? kojaqom_get_place_visibility_status( $post_id ) : 'public';
		$until  = trim( (string) get_post_meta( $post_id, '_kojaqom_hidden_until', true ) );
		if ( $is_blk ) {
			echo '<span style="display:inline-block;padding:2px 7px;border-radius:6px;background:#dc2626;color:#fff;font-size:11px;font-weight:700;">🚫 مسدودی تخلف</span> ';
		}
		if ( 'page_blocked' === $vis ) {
			echo '<span style="display:inline-block;padding:2px 7px;border-radius:6px;background:#fee2e2;color:#991b1b;border:1px solid #fecaca;font-size:11px;font-weight:700;">⛔ صفحه نمایشی مسدود</span>';
		} elseif ( 'temp_hidden' === $vis ) {
			$until_txt = '' !== $until ? ' (تا ' . esc_html( function_exists( 'kojaqom_jdate' ) ? kojaqom_jdate( $until ) : $until ) . ')' : '';
			echo '<span style="display:inline-block;padding:2px 7px;border-radius:6px;background:#fef3c7;color:#92400e;border:1px solid #fde68a;font-size:11px;font-weight:700;">👁 مخفی موقت' . $until_txt . '</span>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
		} elseif ( ! $is_blk ) {
			echo '<span style="display:inline-block;padding:2px 7px;border-radius:6px;background:#dcfce7;color:#166534;font-size:11px;font-weight:600;">عمومی و فعال</span>';
		}
	},
	10,
	2
);

add_filter(
	'post_row_actions',
	static function ( array $actions, WP_Post $post ): array {
		if ( 'kojaqom_place' !== $post->post_type || ! current_user_can( 'edit_post', $post->ID ) ) {
			return $actions;
		}
		$vis      = function_exists( 'kojaqom_get_place_visibility_status' ) ? kojaqom_get_place_visibility_status( (int) $post->ID ) : 'public';
		$base_url = admin_url( 'admin.php?action=kojaqom_set_place_vis&post_id=' . (int) $post->ID );
		if ( 'temp_hidden' !== $vis ) {
			$hide_url                      = wp_nonce_url( add_query_arg( 'vis', 'temp_hidden', $base_url ), 'kojaqom_place_vis_' . $post->ID );
			$actions['kq_vis_temp_hidden'] = '<a href="' . esc_url( $hide_url ) . '" style="color:#b45309;">مخفی موقت</a>';
		}
		if ( 'page_blocked' !== $vis ) {
			$blk_url                        = wp_nonce_url( add_query_arg( 'vis', 'page_blocked', $base_url ), 'kojaqom_place_vis_' . $post->ID );
			$actions['kq_vis_page_blocked'] = '<a href="' . esc_url( $blk_url ) . '" style="color:#b91c1c;">مسدودی صفحه نمایشی</a>';
		}
		if ( 'public' !== $vis ) {
			$pub_url                  = wp_nonce_url( add_query_arg( 'vis', 'public', $base_url ), 'kojaqom_place_vis_' . $post->ID );
			$actions['kq_vis_public'] = '<a href="' . esc_url( $pub_url ) . '" style="color:#0f766e;font-weight:700;">نمایش عمومی مجدد</a>';
		}
		return $actions;
	},
	10,
	2
);

add_action(
	'admin_action_kojaqom_set_place_vis',
	static function (): void {
		$pid = absint( $_GET['post_id'] ?? 0 );
		$vis = sanitize_key( wp_unslash( $_GET['vis'] ?? 'public' ) );
		if ( $pid <= 0 || 'kojaqom_place' !== get_post_type( $pid ) || ! current_user_can( 'edit_post', $pid ) ) {
			wp_die( 'دسترسی غیرمجاز' );
		}
		check_admin_referer( 'kojaqom_place_vis_' . $pid );
		if ( function_exists( 'kojaqom_set_place_visibility_status' ) ) {
			$existing_notice = (string) get_post_meta( $pid, '_kojaqom_visibility_notice', true );
			$existing_until  = 'temp_hidden' === $vis ? (string) get_post_meta( $pid, '_kojaqom_hidden_until', true ) : '';
			kojaqom_set_place_visibility_status( $pid, $vis, 'public' === $vis ? '' : $existing_notice, $existing_until );
		}
		wp_safe_redirect( admin_url( 'edit.php?post_type=kojaqom_place' ) );
		exit;
	}
);

/**
 * Add an admin visibility filter dropdown on the Places list table (`edit.php?post_type=kojaqom_place`).
 */
add_action(
	'restrict_manage_posts',
	static function ( string $post_type ): void {
		if ( 'kojaqom_place' !== $post_type ) {
			return;
		}
		$cur = isset( $_GET['kq_vis_filter'] ) ? sanitize_key( wp_unslash( $_GET['kq_vis_filter'] ) ) : '';
		?>
		<select name="kq_vis_filter">
			<option value=""><?php echo esc_html( 'همه وضعیت‌های نمایش عمومی' ); ?></option>
			<option value="public" <?php selected( $cur, 'public' ); ?>>عمومی و فعال</option>
			<option value="temp_hidden" <?php selected( $cur, 'temp_hidden' ); ?>>👁 مخفی موقت</option>
			<option value="page_blocked" <?php selected( $cur, 'page_blocked' ); ?>>⛔ صفحه نمایشی مسدود</option>
			<option value="violation_blocked" <?php selected( $cur, 'violation_blocked' ); ?>>🚫 مسدودی تخلف (بلاک کامل)</option>
		</select>
		<?php
	}
);

add_action(
	'pre_get_posts',
	static function ( WP_Query $query ): void {
		if ( ! is_admin() || ! $query->is_main_query() || 'kojaqom_place' !== $query->get( 'post_type' ) ) {
			return;
		}
		$vis_filter = isset( $_GET['kq_vis_filter'] ) ? sanitize_key( wp_unslash( $_GET['kq_vis_filter'] ) ) : '';
		if ( '' === $vis_filter ) {
			return;
		}
		if ( 'violation_blocked' === $vis_filter && function_exists( 'kojaqom_get_blocked_place_ids' ) ) {
			$blk = kojaqom_get_blocked_place_ids();
			$query->set( 'post__in', ! empty( $blk ) ? $blk : array( 0 ) );
			return;
		}
		if ( in_array( $vis_filter, array( 'temp_hidden', 'page_blocked' ), true ) ) {
			$mq   = (array) $query->get( 'meta_query' );
			$mq[] = array(
				'key'   => '_kojaqom_visibility_status',
				'value' => $vis_filter,
			);
			$query->set( 'meta_query', $mq );
		} elseif ( 'public' === $vis_filter ) {
			$hidden = function_exists( 'kojaqom_get_hidden_or_blocked_place_ids' ) ? kojaqom_get_hidden_or_blocked_place_ids() : array();
			if ( ! empty( $hidden ) ) {
				$query->set( 'post__not_in', $hidden );
			}
		}
	}
);

/**
 * Prevent blocked, display-blocked, and temporarily hidden places from leaking via WordPress native `/wp/v2/kojaqom_place`.
 */
add_filter(
	'rest_kojaqom_place_query',
	static function ( array $args ): array {
		if ( current_user_can( 'kojaqom_manage_owners' ) || current_user_can( 'edit_others_posts' ) ) {
			return $args;
		}
		if ( function_exists( 'kojaqom_get_hidden_or_blocked_place_ids' ) ) {
			$hidden = kojaqom_get_hidden_or_blocked_place_ids();
			if ( ! empty( $hidden ) ) {
				$existing             = isset( $args['post__not_in'] ) && is_array( $args['post__not_in'] ) ? array_map( 'intval', $args['post__not_in'] ) : array();
				$args['post__not_in'] = array_values( array_unique( array_merge( $existing, $hidden ) ) );
			}
		}
		return $args;
	},
	20
);

add_filter(
	'rest_prepare_kojaqom_place',
	static function ( $response, $post ) {
		if ( ! is_object( $post ) || empty( $post->ID ) ) {
			return $response;
		}
		if ( current_user_can( 'kojaqom_manage_owners' ) || current_user_can( 'edit_others_posts' ) ) {
			return $response;
		}
		if ( function_exists( 'kojaqom_is_place_publicly_unavailable' ) && kojaqom_is_place_publicly_unavailable( (int) $post->ID ) ) {
			return new WP_Error( 'kojaqom_place_unavailable', 'صفحه این کسب‌وکار در حال حاضر در دسترس عمومی نیست.', array( 'status' => 404 ) );
		}
		return $response;
	},
	20,
	2
);

/**
 * Block unauthenticated username enumeration via WordPress native `/wp/v2/users` endpoints.
 */
add_filter(
	'rest_endpoints',
	static function ( array $endpoints ): array {
		if ( current_user_can( 'list_users' ) ) {
			return $endpoints;
		}
		unset( $endpoints['/wp/v2/users'], $endpoints['/wp/v2/users/(?P<id>[\d]+)'] );
		return $endpoints;
	},
	20
);

/**
 * Disable XML-RPC (`xmlrpc.php`) to prevent multicall password brute-force amplification on cPanel hosts.
 */
add_filter( 'xmlrpc_enabled', '__return_false', 99 );

/**
 * Keep `kojaqom_place_geo` clean when a place is trashed, deleted, or restored.
 */
add_action(
	'wp_trash_post',
	static function ( int $post_id ): void {
		if ( 'kojaqom_place' !== get_post_type( $post_id ) ) {
			return;
		}
		global $wpdb;
		if ( isset( $wpdb ) && function_exists( 'kojaqom_get_tables' ) ) {
			$t = kojaqom_get_tables();
			$wpdb->delete( $t['place_geo'], array( 'place_id' => $post_id ), array( '%d' ) );
		}
	}
);

add_action(
	'before_delete_post',
	static function ( int $post_id ): void {
		if ( 'kojaqom_place' !== get_post_type( $post_id ) ) {
			return;
		}
		global $wpdb;
		if ( isset( $wpdb ) && function_exists( 'kojaqom_get_tables' ) ) {
			$t = kojaqom_get_tables();
			$wpdb->delete( $t['place_geo'], array( 'place_id' => $post_id ), array( '%d' ) );
		}
	}
);

add_action(
	'untrash_post',
	static function ( int $post_id ): void {
		if ( 'kojaqom_place' === get_post_type( $post_id ) && function_exists( 'kojaqom_sync_place_geo_row' ) ) {
			kojaqom_sync_place_geo_row( $post_id );
		}
	}
);

