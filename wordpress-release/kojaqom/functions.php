<?php
/**
 * KojaQom Theme Functions, Dynamic Appearance CSS Vars, SEO JSON-LD & 100% Self-Hosted RTL Assets (v2.8.0).
 *
 * @package KojaQom
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

define( 'KOJAQOM_THEME_VERSION', '2.8.0' );

/**
 * Safe theme helper to read any editable display page field from System Management.
 */
function kojaqom_ui( string $section, string $key, string $fallback = '' ): string {
	if ( function_exists( 'kojaqom_page_text' ) ) {
		return kojaqom_page_text( $section, $key, $fallback );
	}
	return $fallback;
}

/**
 * Safe theme helper to read a boolean visibility toggle from System Management.
 */
function kojaqom_ui_flag( string $section, string $key, bool $fallback = true ): bool {
	if ( function_exists( 'kojaqom_get_pages_content' ) ) {
		$all = kojaqom_get_pages_content();
		if ( isset( $all[ $section ][ $key ] ) ) {
			return ! empty( $all[ $section ][ $key ] );
		}
	}
	return $fallback;
}

/**
 * Resolve hero or custom banner image from either full URL or bundled theme filename.
 */
function kojaqom_resolve_theme_image( string $value, string $default_file = 'hero_qom_skyline_1794248980296.jpg' ): string {
	$val = trim( $value );
	if ( '' !== $val && preg_match( '#^https?://#i', $val ) ) {
		return esc_url_raw( $val );
	}
	$file = sanitize_file_name( $val );
	if ( '' !== $file && file_exists( get_template_directory() . '/assets/images/' . $file ) ) {
		return get_template_directory_uri() . '/assets/images/' . $file;
	}
	return get_template_directory_uri() . '/assets/images/' . $default_file;
}

/**
 * Setup theme supports and nav menus.
 */
add_action(
	'after_setup_theme',
	static function (): void {
		add_theme_support( 'title-tag' );
		add_theme_support( 'post-thumbnails' );
		add_theme_support( 'custom-logo', array( 'height' => 48, 'width' => 160, 'flex-width' => true ) );
		add_theme_support( 'html5', array( 'search-form', 'comment-form', 'comment-list', 'gallery', 'caption', 'style', 'script' ) );

		register_nav_menus(
			array(
				'primary' => 'منوی اصلی سربرگ کجاقم',
				'footer'  => 'منوی دسترسی سریع پاورقی',
			)
		);
	}
);

/**
 * Enqueue 100% self-hosted Vazirmatn RTL stylesheet, dynamic CSS custom properties,
 * main.js, and local self-hosted Leaflet + MarkerCluster map assets (zero external CDN).
 */
add_action(
	'wp_enqueue_scripts',
	static function (): void {
		wp_enqueue_style( 'kojaqom-style', get_stylesheet_uri(), array(), KOJAQOM_THEME_VERSION );
		wp_enqueue_style( 'kojaqom-app', get_template_directory_uri() . '/assets/css/app.css', array( 'kojaqom-style' ), KOJAQOM_THEME_VERSION );

		// Inject live validated colors & border radius configured in System Management.
		if ( function_exists( 'kojaqom_get_pages_content' ) ) {
			$ap           = kojaqom_get_pages_content()['appearance'] ?? array();
			$primary      = sanitize_hex_color( (string) ( $ap['primary_color'] ?? '#0f766e' ) ) ?: '#0f766e';
			$primary_dark = sanitize_hex_color( (string) ( $ap['primary_dark_color'] ?? '#115e59' ) ) ?: '#115e59';
			$accent       = sanitize_hex_color( (string) ( $ap['accent_color'] ?? '#f59e0b' ) ) ?: '#f59e0b';
			$bg           = sanitize_hex_color( (string) ( $ap['bg_color'] ?? '#f8fafc' ) ) ?: '#f8fafc';
			$surface      = sanitize_hex_color( (string) ( $ap['surface_color'] ?? '#ffffff' ) ) ?: '#ffffff';
			$text         = sanitize_hex_color( (string) ( $ap['text_color'] ?? '#0f172a' ) ) ?: '#0f172a';
			$radius       = max( 0, min( 32, absint( $ap['border_radius'] ?? 16 ) ) );

			$inline_css = sprintf(
				':root{--kq-primary:%1$s;--kq-primary-dark:%2$s;--kq-accent:%3$s;--kq-bg:%4$s;--kq-surface:%5$s;--kq-text:%6$s;--kq-radius:%7$dpx;}',
				$primary,
				$primary_dark,
				$accent,
				$bg,
				$surface,
				$text,
				$radius
			);
			wp_add_inline_style( 'kojaqom-app', $inline_css );
		}

		wp_enqueue_script(
			'kojaqom-main',
			get_template_directory_uri() . '/assets/js/main.js',
			array(),
			KOJAQOM_THEME_VERSION,
			true
		);

		$map_cfg = function_exists( 'kojaqom_get_frontend_map_config' )
			? kojaqom_get_frontend_map_config()
			: array(
				'engine'         => 'leaflet',
				'source'         => 'leaflet_osm',
				'tileUrl'        => 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
				'fallbackUrl'    => '',
				'attribution'    => '© OpenStreetMap contributors',
				'minZoom'        => 8,
				'maxZoom'        => 19,
				'defaultZoom'    => 13,
				'restrictBounds' => false,
				'bounds'         => array( 'south' => 34.14, 'north' => 35.06, 'west' => 50.08, 'east' => 51.56 ),
			);

		wp_localize_script(
			'kojaqom-main',
			'kojaqomData',
			array(
				'restUrl'            => esc_url_raw( rest_url( 'kojaqom/v1/' ) ),
				'nonce'              => wp_create_nonce( 'wp_rest' ),
				'homeUrl'            => esc_url_raw( home_url( '/' ) ),
				'defaultLat'         => 34.6416,
				'defaultLng'         => 50.8789,
				'isLoggedIn'         => is_user_logged_in(),
				'bookmarkAddLabel'   => kojaqom_ui( 'place_detail', 'bookmark_btn', 'نشان کردن' ),
				'bookmarkSavedLabel' => 'نشان‌شده',
				'mapConfig'          => $map_cfg,
			)
		);

		$needs_map = is_front_page() || is_singular( array( 'kojaqom_place', 'kojaqom_event' ) );
		if ( ! $needs_map && is_page() ) {
			$page_ids = get_option( 'kojaqom_page_ids', array() );
			$cur_id   = get_queried_object_id();
			if (
				is_array( $page_ids ) && (
					$cur_id === (int) ( $page_ids['map'] ?? 0 )
					|| $cur_id === (int) ( $page_ids['submit_place'] ?? 0 )
					|| ( is_user_logged_in() && $cur_id === (int) ( $page_ids['business_portal'] ?? 0 ) )
				)
			) {
				$needs_map = true;
			} else {
				$post_obj = get_post( $cur_id );
				if (
					$post_obj && (
						has_shortcode( $post_obj->post_content, 'kojaqom_map' )
						|| has_shortcode( $post_obj->post_content, 'kojaqom_submit_place' )
						|| ( is_user_logged_in() && has_shortcode( $post_obj->post_content, 'kojaqom_business_portal' ) )
					)
				) {
					$needs_map = true;
				}
			}
		}

		if ( $needs_map ) {
			$use_native_engine = 'native_offline' === (string) ( $map_cfg['engine'] ?? 'leaflet' );
			if ( ! $use_native_engine ) {
				$vendor_uri = get_template_directory_uri() . '/assets/vendor/leaflet';
				wp_enqueue_style( 'leaflet', $vendor_uri . '/leaflet.css', array(), '1.9.4' );
				wp_enqueue_style( 'leaflet-cluster', $vendor_uri . '/MarkerCluster.css', array( 'leaflet' ), '1.5.3' );
				wp_enqueue_style( 'leaflet-cluster-default', $vendor_uri . '/MarkerCluster.Default.css', array( 'leaflet-cluster' ), '1.5.3' );

				wp_enqueue_script( 'leaflet', $vendor_uri . '/leaflet.js', array(), '1.9.4', true );
				wp_enqueue_script( 'leaflet-cluster', $vendor_uri . '/leaflet.markercluster.js', array( 'leaflet' ), '1.5.3', true );
				wp_enqueue_script( 'kojaqom-map', get_template_directory_uri() . '/assets/js/map.js', array( 'leaflet', 'leaflet-cluster', 'kojaqom-main' ), KOJAQOM_THEME_VERSION, true );
			} else {
				// Independent KojaQom Native Offline Tile Engine (zero Leaflet payload).
				wp_enqueue_script( 'kojaqom-map', get_template_directory_uri() . '/assets/js/map.js', array( 'kojaqom-main' ), KOJAQOM_THEME_VERSION, true );
			}
		}
	}
);

/**
 * Send defensive HTTP security headers on frontend WordPress responses & hide WP version generator.
 */
if ( function_exists( 'remove_action' ) ) {
	remove_action( 'wp_head', 'wp_generator' );
}
add_filter( 'the_generator', '__return_empty_string' );

add_action(
	'send_headers',
	static function (): void {
		if ( headers_sent() || is_admin() ) {
			return;
		}
		header( 'X-Content-Type-Options: nosniff' );
		header( 'X-Frame-Options: SAMEORIGIN' );
		header( 'Referrer-Policy: strict-origin-when-cross-origin' );
		header( 'Permissions-Policy: camera=(), microphone=()' );
	}
);

/**
 * Automatically set noindex/nofollow and exclude blocked or temporarily hidden places from XML sitemaps (WP Core + Rank Math).
 */
add_filter(
	'wp_robots',
	static function ( array $robots ): array {
		if ( is_singular( 'kojaqom_place' ) && function_exists( 'kojaqom_is_place_publicly_unavailable' ) && kojaqom_is_place_publicly_unavailable( (int) get_queried_object_id() ) ) {
			$robots['noindex']  = true;
			$robots['nofollow'] = true;
			unset( $robots['index'], $robots['follow'] );
		}
		return $robots;
	},
	99
);

add_filter(
	'rank_math/frontend/robots',
	static function ( $robots ) {
		if ( is_singular( 'kojaqom_place' ) && function_exists( 'kojaqom_is_place_publicly_unavailable' ) && kojaqom_is_place_publicly_unavailable( (int) get_queried_object_id() ) ) {
			if ( is_array( $robots ) ) {
				$robots['index']  = 'noindex';
				$robots['follow'] = 'nofollow';
			}
		}
		return $robots;
	},
	99
);

add_filter(
	'wp_sitemaps_posts_query_args',
	static function ( array $args, string $post_type ): array {
		if ( 'kojaqom_place' === $post_type && function_exists( 'kojaqom_get_hidden_or_blocked_place_ids' ) ) {
			$hidden = kojaqom_get_hidden_or_blocked_place_ids();
			if ( ! empty( $hidden ) ) {
				$existing             = isset( $args['post__not_in'] ) && is_array( $args['post__not_in'] ) ? array_map( 'intval', $args['post__not_in'] ) : array();
				$args['post__not_in'] = array_values( array_unique( array_merge( $existing, $hidden ) ) );
			}
		}
		return $args;
	},
	10,
	2
);

add_filter(
	'rank_math/sitemap/entry',
	static function ( $url, string $type, $object ) {
		if ( 'post' === $type && is_object( $object ) && isset( $object->ID, $object->post_type ) && 'kojaqom_place' === $object->post_type ) {
			if ( function_exists( 'kojaqom_is_place_publicly_unavailable' ) && kojaqom_is_place_publicly_unavailable( (int) $object->ID ) ) {
				return false;
			}
		}
		return $url;
	},
	10,
	3
);

/**
 * Record authentic real visitor page views on single business pages (shared IP dedup prevents double-counting with JS beacon).
 */
add_action(
	'template_redirect',
	static function (): void {
		if ( ! is_singular( 'kojaqom_place' ) || is_admin() || wp_is_json_request() ) {
			return;
		}
		$pid = (int) get_queried_object_id();
		if ( function_exists( 'kojaqom_is_place_publicly_unavailable' ) && kojaqom_is_place_publicly_unavailable( $pid ) ) {
			return;
		}
		if ( function_exists( 'kojaqom_record_place_metric' ) ) {
			kojaqom_record_place_metric( $pid, 'view', true );
		}
	}
);

/**
 * Output OpenGraph Meta Tags & Schema.org JSON-LD Structured Data for SEO Rich Results.
 */
add_action(
	'wp_head',
	static function (): void {
		$settings   = function_exists( 'kojaqom_get_site_settings' ) ? kojaqom_get_site_settings() : array();
		$site_title = (string) ( $settings['site_title'] ?? get_bloginfo( 'name' ) );
		$site_desc  = (string) ( $settings['site_description'] ?? get_bloginfo( 'description' ) );

		$og_title = is_singular() ? get_the_title() . ' | ' . $site_title : $site_title;
		$og_desc  = is_singular() ? wp_strip_all_tags( get_the_excerpt() ) : $site_desc;
		$og_url   = is_singular() ? get_permalink() : home_url( '/' );
		$og_img   = is_singular() ? kojaqom_get_card_image( get_the_ID() ) : kojaqom_resolve_theme_image( kojaqom_ui( 'home', 'hero_image', 'hero_qom_skyline_1794248980296.jpg' ) );
		$og_type  = is_singular( 'kojaqom_article' ) ? 'article' : 'website';

		if ( is_singular( 'kojaqom_place' ) && function_exists( 'kojaqom_is_place_publicly_unavailable' ) && kojaqom_is_place_publicly_unavailable( (int) get_queried_object_id() ) ) {
			return;
		}

		$has_seo_plugin = defined( 'WPSEO_VERSION' ) || defined( 'RANK_MATH_VERSION' ) || defined( 'AIOSEO_VERSION' ) || defined( 'SEOPRESS_VERSION' );
		if ( ! $has_seo_plugin ) {
			echo '<meta property="og:locale" content="fa_IR" />' . "\n";
			echo '<meta property="og:site_name" content="' . esc_attr( $site_title ) . '" />' . "\n";
			echo '<meta property="og:type" content="' . esc_attr( $og_type ) . '" />' . "\n";
			echo '<meta property="og:title" content="' . esc_attr( $og_title ) . '" />' . "\n";
			echo '<meta property="og:description" content="' . esc_attr( mb_substr( $og_desc, 0, 220 ) ) . '" />' . "\n";
			echo '<meta property="og:url" content="' . esc_url( $og_url ) . '" />' . "\n";
			echo '<meta property="og:image" content="' . esc_url( $og_img ) . '" />' . "\n";
			echo '<meta name="twitter:card" content="summary_large_image" />' . "\n";
		}

		$schema = null;
		if ( is_singular( 'kojaqom_place' ) ) {
			$pid     = get_the_ID();
			$ptype   = (string) get_post_meta( $pid, '_kojaqom_place_type', true );
			$lat     = (float) ( get_post_meta( $pid, '_kojaqom_lat', true ) ?: 34.6416 );
			$lng     = (float) ( get_post_meta( $pid, '_kojaqom_lng', true ) ?: 50.8789 );
			$rating  = (float) get_post_meta( $pid, '_kojaqom_rating', true );
			$phone   = (string) get_post_meta( $pid, '_kojaqom_phone', true );
			$address = (string) get_post_meta( $pid, '_kojaqom_address', true );
			$rcount  = (int) get_comments_number( $pid );

			if ( 'online_business' === $ptype ) {
				$same_as = array();
				$web     = (string) get_post_meta( $pid, '_kojaqom_website', true );
				$ig      = (string) get_post_meta( $pid, '_kojaqom_instagram', true );
				$tg      = (string) get_post_meta( $pid, '_kojaqom_telegram', true );
				$et      = (string) get_post_meta( $pid, '_kojaqom_eitaa', true );
				if ( '' !== $web ) {
					$same_as[] = $web;
				}
				if ( '' !== $ig ) {
					$same_as[] = 'https://instagram.com/' . ltrim( $ig, '@' );
				}
				if ( '' !== $tg ) {
					$same_as[] = 'https://t.me/' . ltrim( $tg, '@' );
				}
				if ( '' !== $et ) {
					$same_as[] = 'https://eitaa.com/' . ltrim( $et, '@' );
				}
				$schema = array(
					'@context'    => 'https://schema.org',
					'@type'       => 'OnlineStore',
					'name'        => get_the_title( $pid ),
					'description' => wp_strip_all_tags( get_the_excerpt( $pid ) ),
					'url'         => get_permalink( $pid ),
					'image'       => $og_img,
					'telephone'   => $phone,
					'areaServed'  => array(
						'@type' => 'City',
						'name'  => 'قم',
					),
				);
				if ( ! empty( $same_as ) ) {
					$schema['sameAs'] = $same_as;
				}
				$has_phys = '1' === (string) get_post_meta( $pid, '_kojaqom_has_physical_address', true );
				$clean_ad = trim( $address );
				if ( '' !== $clean_ad && 'فعالیت آنلاین در شهر قم' !== $clean_ad ) {
					$schema['address'] = array(
						'@type'           => 'PostalAddress',
						'streetAddress'   => $clean_ad,
						'addressLocality' => 'قم',
						'addressCountry'  => 'IR',
					);
					if ( $has_phys && $lat && $lng ) {
						$schema['geo'] = array(
							'@type'     => 'GeoCoordinates',
							'latitude'  => $lat,
							'longitude' => $lng,
						);
					}
				}
			} else {
				$schema = array(
					'@context'    => 'https://schema.org',
					'@type'       => 'landmark' === $ptype ? 'TouristAttraction' : 'LocalBusiness',
					'name'        => get_the_title( $pid ),
					'description' => wp_strip_all_tags( get_the_excerpt( $pid ) ),
					'url'         => get_permalink( $pid ),
					'image'       => $og_img,
					'telephone'   => $phone,
					'address'     => array(
						'@type'           => 'PostalAddress',
						'streetAddress'   => $address,
						'addressLocality' => 'قم',
						'addressCountry'  => 'IR',
					),
					'geo'         => array(
						'@type'     => 'GeoCoordinates',
						'latitude'  => $lat,
						'longitude' => $lng,
					),
				);
			}
			// Emit aggregateRating only when real approved reviews and valid rating exist.
			if ( $rcount > 0 && $rating >= 1.0 ) {
				$schema['aggregateRating'] = array(
					'@type'       => 'AggregateRating',
					'ratingValue' => number_format( $rating, 1, '.', '' ),
					'reviewCount' => $rcount,
					'bestRating'  => '5',
					'worstRating' => '1',
				);
			}
		} elseif ( is_singular( 'kojaqom_event' ) ) {
			$eid       = get_the_ID();
			$ev_date   = (string) get_post_meta( $eid, '_kojaqom_event_date', true );
			$ev_status = (string) get_post_meta( $eid, '_kojaqom_event_status', true );
			$start_iso = preg_match( '/^\d{4}-\d{2}-\d{2}/', $ev_date ) ? $ev_date : get_the_date( 'c', $eid );
			$schema    = array(
				'@context'    => 'https://schema.org',
				'@type'       => 'Event',
				'name'        => get_the_title( $eid ),
				'description' => wp_strip_all_tags( get_the_excerpt( $eid ) ),
				'url'         => get_permalink( $eid ),
				'image'       => $og_img,
				'startDate'   => $start_iso,
				'location'    => array(
					'@type' => 'Place',
					'name'  => (string) get_post_meta( $eid, '_kojaqom_event_location', true ) ?: 'قم',
					'address' => array(
						'@type'           => 'PostalAddress',
						'addressLocality' => 'قم',
						'addressCountry'  => 'IR',
					),
				),
			);
			if ( 'ended' !== $ev_status ) {
				$schema['eventStatus'] = 'https://schema.org/EventScheduled';
			} else {
				$schema['endDate'] = $start_iso;
			}
		} elseif ( is_singular( 'kojaqom_article' ) ) {
			$aid    = get_the_ID();
			$schema = array(
				'@context'      => 'https://schema.org',
				'@type'         => 'Article',
				'headline'      => get_the_title( $aid ),
				'description'   => wp_strip_all_tags( get_the_excerpt( $aid ) ),
				'image'         => $og_img,
				'datePublished' => get_the_date( 'c', $aid ),
				'dateModified'  => get_the_modified_date( 'c', $aid ),
				'publisher'     => array(
					'@type' => 'Organization',
					'name'  => $site_title,
				),
			);
		} elseif ( is_singular( 'kojaqom_collection' ) ) {
			$cid     = get_the_ID();
			$c_raw   = (string) get_post_meta( $cid, '_kojaqom_collection_place_ids', true );
			$c_ids   = array_values( array_unique( array_filter( array_map( 'absint', explode( ',', $c_raw ) ) ) ) );
			$items   = array();
			$pos     = 1;
			foreach ( $c_ids as $pl_id ) {
				if ( 'publish' !== get_post_status( $pl_id ) ) {
					continue;
				}
				if ( function_exists( 'kojaqom_is_place_publicly_unavailable' ) && kojaqom_is_place_publicly_unavailable( $pl_id ) ) {
					continue;
				}
				$items[] = array(
					'@type'    => 'ListItem',
					'position' => $pos++,
					'name'     => get_the_title( $pl_id ),
					'url'      => get_permalink( $pl_id ),
				);
			}
			$schema = array(
				'@context'        => 'https://schema.org',
				'@type'           => 'ItemList',
				'name'            => get_the_title( $cid ),
				'description'     => wp_strip_all_tags( get_the_excerpt( $cid ) ),
				'url'             => get_permalink( $cid ),
				'numberOfItems'   => count( $items ),
				'itemListElement' => $items,
			);
		}

		if ( is_array( $schema ) ) {
			echo '<script type="application/ld+json">' . wp_json_encode( $schema, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_HEX_TAG | JSON_HEX_AMP ) . '</script>' . "\n";
		}
	},
	5
);

/**
 * Show admin notice if `kojaqom-core` plugin is not active.
 */
add_action(
	'admin_notices',
	static function (): void {
		if ( ! defined( 'KOJAQOM_CORE_VERSION' ) && current_user_can( 'activate_plugins' ) ) {
			echo '<div class="notice notice-warning"><p><strong>پوسته کجاقم:</strong> برای فعال‌سازی مکان‌ها، نقشه هوشمند، پرتال اصناف، ویرایشگر صفحات نمایشی و CRM لطفاً افزونه <code>KojaQom Core</code> را نصب و فعال کنید.</p></div>';
		}
	}
);

/**
 * Resolve place/event/article thumbnail URL with bundled Qom fallback image.
 */
function kojaqom_get_card_image( int $post_id ): string {
	$thumb = get_the_post_thumbnail_url( $post_id, 'large' );
	if ( $thumb ) {
		return $thumb;
	}
	$bundled = sanitize_file_name( (string) get_post_meta( $post_id, '_kojaqom_theme_image', true ) );
	if ( '' !== $bundled && file_exists( get_template_directory() . '/assets/images/' . $bundled ) ) {
		return get_template_directory_uri() . '/assets/images/' . $bundled;
	}
	return get_template_directory_uri() . '/assets/images/hero_qom_skyline_1794248980296.jpg';
}

/**
 * Human-readable Persian label for price level (editable in System Management).
 */
function kojaqom_price_label( string $level ): string {
	$map = array(
		'economic' => kojaqom_ui( 'explore', 'price_economic', 'اقتصادی' ),
		'moderate' => kojaqom_ui( 'explore', 'price_moderate', 'متوسط' ),
		'upscale'  => kojaqom_ui( 'explore', 'price_upscale', 'ویژه' ),
		'luxury'   => kojaqom_ui( 'explore', 'price_luxury', 'لوکس' ),
	);
	return $map[ $level ] ?? $map['moderate'];
}

/**
 * Render consistent RTL Persian pagination across archives, taxonomies, and search results.
 */
function kojaqom_pagination(): void {
	the_posts_pagination(
		array(
			'prev_text' => esc_html( kojaqom_ui( 'explore', 'prev_page', 'قبلی' ) ),
			'next_text' => esc_html( kojaqom_ui( 'explore', 'next_page', 'بعدی' ) ),
		)
	);
}

/**
 * Format post publish date in Jalali calendar with Persian digits when KojaQom Core is active.
 */
function kojaqom_format_post_date( int $post_id = 0 ): string {
	$pid = $post_id > 0 ? $post_id : (int) get_the_ID();
	if ( function_exists( 'kojaqom_jdate' ) ) {
		$iso = get_post_time( 'Y-m-d', false, $pid );
		if ( is_string( $iso ) && '' !== $iso ) {
			return kojaqom_jdate( $iso );
		}
	}
	return (string) get_the_date( '', $pid );
}

/**
 * Check if a place is currently open based on its `_kojaqom_working_hours` JSON meta.
 * Delegates to KojaQom Core helper (`kojaqom_core_is_place_open_now`) as single source of truth.
 */
function kojaqom_is_place_open_now( int $post_id ): bool {
	if ( function_exists( 'kojaqom_core_is_place_open_now' ) ) {
		return kojaqom_core_is_place_open_now( $post_id );
	}
	return true;
}
