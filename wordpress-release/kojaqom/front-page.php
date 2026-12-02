<?php
/**
 * Dynamic 10-Section Homepage for KojaQom Theme (v2.8.0 — 100% editable from System Management).
 *
 * @package KojaQom
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

get_header();

$sections    = function_exists( 'kojaqom_get_homepage_sections' ) ? kojaqom_get_homepage_sections() : array();
$explore_url = get_post_type_archive_link( 'kojaqom_place' ) ?: home_url( '/places/' );
$online_url  = function_exists( 'kojaqom_get_page_url' ) ? kojaqom_get_page_url( 'online_businesses', 'online-businesses' ) : home_url( '/online-businesses/' );
$map_url     = function_exists( 'kojaqom_get_page_url' ) ? kojaqom_get_page_url( 'map', 'qom-map' ) : home_url( '/qom-map/' );
$submit_url  = function_exists( 'kojaqom_get_page_url' ) ? kojaqom_get_page_url( 'submit_place', 'submit-place' ) : home_url( '/submit-place/' );
$portal_url  = function_exists( 'kojaqom_get_page_url' ) ? kojaqom_get_page_url( 'business_portal', 'business-portal' ) : home_url( '/business-portal/' );
$hero_img    = kojaqom_resolve_theme_image( kojaqom_ui( 'home', 'hero_image', 'hero_qom_skyline_1794248980296.jpg' ) );
$cats        = get_terms( array( 'taxonomy' => 'place_category', 'parent' => 0, 'hide_empty' => false ) );
$hoods       = get_terms( array( 'taxonomy' => 'place_neighborhood', 'hide_empty' => false ) );
$cnt_suffix  = kojaqom_ui( 'home', 'count_suffix', 'مکان' );
$physical_clause = array(
	'relation' => 'OR',
	array( 'key' => '_kojaqom_place_type', 'compare' => 'NOT EXISTS' ),
	array( 'key' => '_kojaqom_place_type', 'value' => 'online_business', 'compare' => '!=' ),
);
$hidden_place_ids = function_exists( 'kojaqom_get_hidden_or_blocked_place_ids' ) ? kojaqom_get_hidden_or_blocked_place_ids() : array();

foreach ( $sections as $sec ) :
	if ( empty( $sec['enabled'] ) ) {
		continue;
	}
	$key   = (string) ( $sec['key'] ?? '' );
	$limit = max( 1, (int) ( $sec['limit'] ?? 6 ) );

	if ( 'hero' === $key ) :
		$hero_sub = kojaqom_ui( 'home', 'hero_subtitle', (string) ( $sec['subtitle'] ?? '' ) );
		?>
		<section class="kq-hero" style="background-image: linear-gradient(135deg, rgba(15,23,42,0.82), rgba(15,118,110,0.72)), url('<?php echo esc_url( $hero_img ); ?>');">
			<div class="kq-container kq-hero-content">
				<span class="kq-badge kq-badge-amber"><?php echo esc_html( kojaqom_ui( 'home', 'hero_badge', 'مرجع رسمی گردشگری و کسب‌وکارهای شهر قم' ) ); ?></span>
				<h1><?php echo esc_html( kojaqom_ui( 'home', 'hero_title', 'قم را هوشمندانه کشف کنید' ) ); ?></h1>
				<p><?php echo esc_html( $hero_sub ); ?></p>

				<form class="kq-hero-search" method="get" action="<?php echo esc_url( $explore_url ); ?>">
					<input type="search" name="q" class="kq-input" placeholder="<?php echo esc_attr( kojaqom_ui( 'home', 'hero_search_placeholder', 'جستجوی رستوران، کافه، تیمچه، سوهان، هتل...' ) ); ?>" />
					<select name="place_cat" class="kq-select">
						<option value=""><?php echo esc_html( kojaqom_ui( 'home', 'hero_all_cats_label', 'همه دسته‌ها' ) ); ?></option>
						<?php if ( is_array( $cats ) ) : ?>
							<?php foreach ( $cats as $c ) : ?>
								<option value="<?php echo esc_attr( $c->slug ); ?>"><?php echo esc_html( $c->name ); ?></option>
							<?php endforeach; ?>
						<?php endif; ?>
					</select>
					<select name="neighborhood" class="kq-select">
						<option value=""><?php echo esc_html( kojaqom_ui( 'home', 'hero_all_hoods_label', 'همه محله‌ها' ) ); ?></option>
						<?php if ( is_array( $hoods ) ) : ?>
							<?php foreach ( $hoods as $h ) : ?>
								<option value="<?php echo esc_attr( $h->slug ); ?>"><?php echo esc_html( $h->name ); ?></option>
							<?php endforeach; ?>
						<?php endif; ?>
					</select>
					<button type="submit" class="kq-btn kq-btn-primary"><?php echo esc_html( kojaqom_ui( 'home', 'hero_search_btn', 'جستجو در قم' ) ); ?></button>
				</form>
			</div>
		</section>
		<?php
	elseif ( 'categories' === $key && is_array( $cats ) && ! empty( $cats ) ) :
		?>
		<section class="kq-section kq-container">
			<div class="kq-section-head">
				<div>
					<h2><?php echo esc_html( (string) $sec['title'] ); ?></h2>
					<p class="kq-muted"><?php echo esc_html( (string) $sec['subtitle'] ); ?></p>
				</div>
				<a class="kq-link" href="<?php echo esc_url( $explore_url ); ?>"><?php echo esc_html( kojaqom_ui( 'home', 'cats_more_label', 'مشاهده همه ←' ) ); ?></a>
			</div>
			<div class="kq-cat-grid">
				<?php foreach ( array_slice( $cats, 0, $limit ) as $c ) : ?>
					<a class="kq-cat-card" href="<?php echo esc_url( get_term_link( $c ) ); ?>">
						<strong><?php echo esc_html( $c->name ); ?></strong>
						<p class="kq-muted"><?php echo esc_html( wp_trim_words( (string) $c->description, 14 ) ); ?></p>
						<?php $c_vis_cnt = function_exists( 'kojaqom_count_visible_places_in_term' ) ? kojaqom_count_visible_places_in_term( (int) $c->term_id, 'place_category' ) : (int) $c->count; ?>
						<span class="kq-badge"><?php echo esc_html( number_format_i18n( $c_vis_cnt ) . ' ' . $cnt_suffix ); ?></span>
					</a>
				<?php endforeach; ?>
			</div>
		</section>
		<?php
	elseif ( 'featured_places' === $key ) :
		$q = new WP_Query(
			array(
				'post_type'      => 'kojaqom_place',
				'post_status'    => 'publish',
				'posts_per_page' => $limit,
				'post__not_in'   => $hidden_place_ids,
				'meta_query'     => array(
					'relation' => 'AND',
					array( 'key' => '_kojaqom_is_featured', 'value' => '1' ),
					$physical_clause,
				),
			)
		);
		if ( $q->have_posts() ) :
			?>
			<section class="kq-section kq-container">
				<div class="kq-section-head">
					<div>
						<h2><?php echo esc_html( (string) $sec['title'] ); ?></h2>
						<p class="kq-muted"><?php echo esc_html( (string) $sec['subtitle'] ); ?></p>
					</div>
					<a class="kq-link" href="<?php echo esc_url( $explore_url ); ?>"><?php echo esc_html( kojaqom_ui( 'home', 'places_more_label', 'همه مکان‌ها ←' ) ); ?></a>
				</div>
				<div class="kq-grid-3">
					<?php while ( $q->have_posts() ) : $q->the_post(); ?>
						<?php get_template_part( 'template-parts/places/card' ); ?>
					<?php endwhile; wp_reset_postdata(); ?>
				</div>
			</section>
			<?php
		endif;
	elseif ( 'online_businesses' === $key ) :
		$oq = new WP_Query(
			array(
				'post_type'      => 'kojaqom_place',
				'post_status'    => 'publish',
				'posts_per_page' => $limit,
				'post__not_in'   => $hidden_place_ids,
				'meta_query'     => array(
					array(
						'key'   => '_kojaqom_place_type',
						'value' => 'online_business',
					),
				),
				'orderby'        => 'date',
				'order'          => 'DESC',
			)
		);
		if ( $oq->have_posts() ) :
			?>
			<section class="kq-section kq-container">
				<div class="kq-section-head">
					<div>
						<span class="kq-badge kq-badge-indigo" style="margin-bottom:0.35rem;">بخش اختصاصی آنلاین</span>
						<h2><?php echo esc_html( (string) $sec['title'] ); ?></h2>
						<p class="kq-muted"><?php echo esc_html( (string) $sec['subtitle'] ); ?></p>
					</div>
					<a class="kq-link" href="<?php echo esc_url( $online_url ); ?>"><?php echo esc_html( kojaqom_ui( 'home', 'online_more_label', 'همه کسب‌وکارهای آنلاین قم ←' ) ); ?></a>
				</div>
				<div class="kq-grid-3">
					<?php while ( $oq->have_posts() ) : $oq->the_post(); ?>
						<?php get_template_part( 'template-parts/places/card' ); ?>
					<?php endwhile; wp_reset_postdata(); ?>
				</div>
			</section>
			<?php
		endif;
	elseif ( 'collections' === $key ) :
		$col_url = get_post_type_archive_link( 'kojaqom_collection' ) ?: home_url( '/collections/' );
		$cq      = new WP_Query(
			array(
				'post_type'      => 'kojaqom_collection',
				'post_status'    => 'publish',
				'posts_per_page' => $limit,
				'orderby'        => 'date',
				'order'          => 'DESC',
			)
		);
		if ( $cq->have_posts() ) :
			?>
			<section class="kq-section kq-container">
				<div class="kq-section-head">
					<div>
						<span class="kq-badge kq-badge-teal" style="margin-bottom:0.35rem;">راهنماهای موضوعی قم</span>
						<h2><?php echo esc_html( (string) $sec['title'] ); ?></h2>
						<p class="kq-muted"><?php echo esc_html( (string) $sec['subtitle'] ); ?></p>
					</div>
					<a class="kq-link" href="<?php echo esc_url( $col_url ); ?>"><?php echo esc_html( kojaqom_ui( 'home', 'collections_more_label', 'همه کالکشن‌های قم ←' ) ); ?></a>
				</div>
				<div class="kq-grid-3">
					<?php while ( $cq->have_posts() ) : $cq->the_post();
						$cid       = get_the_ID();
						$c_scope   = (string) ( get_post_meta( $cid, '_kojaqom_collection_scope', true ) ?: 'physical' );
						$c_badge   = trim( (string) get_post_meta( $cid, '_kojaqom_collection_badge', true ) );
						$c_ids_raw = (string) get_post_meta( $cid, '_kojaqom_collection_place_ids', true );
						$c_ids     = array_values( array_unique( array_filter( array_map( 'absint', explode( ',', $c_ids_raw ) ) ) ) );
						if ( ! empty( $c_ids ) && ! empty( $hidden_place_ids ) ) {
							$c_ids = array_values( array_diff( $c_ids, $hidden_place_ids ) );
						}
						$c_cnt_fa  = function_exists( 'kojaqom_fa_digits' ) ? kojaqom_fa_digits( (string) count( $c_ids ) ) : (string) count( $c_ids );
						?>
						<article class="kq-card kq-place-card kq-collection-card">
							<div class="kq-card-thumb">
								<a href="<?php the_permalink(); ?>" style="display:block;width:100%;height:100%;">
									<img class="kq-card-img" src="<?php echo esc_url( kojaqom_get_card_image( $cid ) ); ?>" alt="<?php the_title_attribute(); ?>" loading="lazy" />
								</a>
								<div class="kq-card-overlay-badges">
									<?php if ( '' !== $c_badge ) : ?><span class="kq-badge kq-badge-amber"><?php echo esc_html( $c_badge ); ?></span><?php endif; ?>
									<?php if ( function_exists( 'kojaqom_label' ) ) : ?><span class="kq-badge <?php echo 'online' === $c_scope ? 'kq-badge-indigo' : 'kq-badge-teal'; ?>"><?php echo esc_html( kojaqom_label( 'collection_scope', $c_scope ) ); ?></span><?php endif; ?>
								</div>
							</div>
							<div class="kq-card-body">
								<div class="kq-card-meta">
									<span><?php echo esc_html( $c_cnt_fa . ' مکان و کسب‌وکار برگزیده' ); ?></span>
								</div>
								<h3><a href="<?php the_permalink(); ?>"><?php the_title(); ?></a></h3>
								<p class="kq-muted"><?php echo esc_html( wp_trim_words( get_the_excerpt(), 18 ) ); ?></p>
							</div>
						</article>
					<?php endwhile; wp_reset_postdata(); ?>
				</div>
			</section>
			<?php
		endif;
	elseif ( 'special_offers' === $key ) :
		global $wpdb;
		$home_offers = array();
		if ( function_exists( 'kojaqom_get_tables' ) ) {
			$t_off       = kojaqom_get_tables();
			$home_offers = (array) $wpdb->get_results(
				$wpdb->prepare(
					"SELECT o.*, p.post_title AS place_title
					 FROM {$t_off['offers']} o
					 INNER JOIN {$wpdb->posts} p ON p.ID = o.place_id AND p.post_status = 'publish' AND p.post_type = 'kojaqom_place'
					 WHERE o.status = 'active' AND o.expires_at >= %s
					 ORDER BY o.expires_at ASC, o.id DESC
					 LIMIT 12",
					current_time( 'mysql' )
				)
			);
			if ( ! empty( $hidden_place_ids ) && ! empty( $home_offers ) ) {
				$home_offers = array_values(
					array_filter(
						$home_offers,
						static function ( $hoff_row ) use ( $hidden_place_ids ): bool {
							return ! in_array( (int) $hoff_row->place_id, $hidden_place_ids, true );
						}
					)
				);
			}
			$home_offers = array_slice( $home_offers, 0, 3 );
		}
		$offers_page_url = function_exists( 'kojaqom_get_page_url' ) ? kojaqom_get_page_url( 'offers', 'special-offers' ) : home_url( '/special-offers/' );
		$q               = new WP_Query(
			array(
				'post_type'      => 'kojaqom_place',
				'post_status'    => 'publish',
				'posts_per_page' => $limit,
				'post__not_in'   => $hidden_place_ids,
				'meta_query'     => array( array( 'key' => '_kojaqom_is_promoted', 'value' => '1' ) ),
			)
		);
		if ( ! empty( $home_offers ) || $q->have_posts() ) :
			?>
			<section class="kq-section kq-section-tint">
				<div class="kq-container">
					<div class="kq-section-head">
						<div>
							<h2><?php echo esc_html( (string) $sec['title'] ); ?></h2>
							<p class="kq-muted"><?php echo esc_html( (string) $sec['subtitle'] ); ?></p>
						</div>
						<a class="kq-link" href="<?php echo esc_url( $offers_page_url ); ?>">مشاهده همه تخفیف‌ها و پیشنهادها ←</a>
					</div>
					<?php if ( ! empty( $home_offers ) ) : ?>
						<?php $now_home_ts = current_time( 'timestamp' ); ?>
						<div class="kq-grid-3" style="margin-bottom:1.5rem;">
							<?php foreach ( $home_offers as $hoff ) :
								$hpid      = (int) $hoff->place_id;
								$hexp      = function_exists( 'kojaqom_jdate' ) ? kojaqom_jdate( (string) $hoff->expires_at ) : substr( (string) $hoff->expires_at, 0, 10 );
								$hexp_ts   = strtotime( (string) $hoff->expires_at );
								$h_rem_hrs = ( $hexp_ts && $hexp_ts > $now_home_ts ) ? (int) ceil( ( $hexp_ts - $now_home_ts ) / HOUR_IN_SECONDS ) : 0;
								?>
								<article class="kq-card kq-offer-card">
									<div class="kq-offer-head">
										<span class="kq-badge kq-badge-rose">🏷 <?php echo esc_html( (string) $hoff->discount_label ); ?></span>
										<?php if ( $h_rem_hrs > 0 && $h_rem_hrs <= 48 ) : ?>
											<span class="kq-badge kq-badge-amber">⏳ رو به اتمام</span>
										<?php endif; ?>
										<?php if ( function_exists( 'kojaqom_label' ) ) : ?>
											<span class="kq-badge <?php echo 'online' === (string) $hoff->offer_scope ? 'kq-badge-indigo' : 'kq-badge-teal'; ?>"><?php echo esc_html( kojaqom_label( 'offer_scope', (string) $hoff->offer_scope ) ); ?></span>
										<?php endif; ?>
									</div>
									<h3 style="margin:0.6rem 0 0.25rem;font-size:1.02rem;"><?php echo esc_html( (string) $hoff->title ); ?></h3>
									<div class="kq-offer-place">
										<a href="<?php echo esc_url( get_permalink( $hpid ) ); ?>" style="font-weight:700;color:var(--kq-primary);"><?php echo esc_html( (string) $hoff->place_title ); ?></a>
										<?php
										if ( function_exists( 'kojaqom_render_place_ticks_html' ) ) {
											echo kojaqom_render_place_ticks_html( $hpid, 'sm' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
										}
										?>
									</div>
									<?php if ( '' !== trim( (string) $hoff->coupon_code ) ) : ?>
										<div class="kq-coupon-box">
											<code class="kq-coupon-code" dir="ltr"><?php echo esc_html( (string) $hoff->coupon_code ); ?></code>
											<button type="button" class="kq-btn kq-btn-primary" style="padding:0.35rem 0.75rem;font-size:0.78rem;" data-kq-copy-coupon="<?php echo esc_attr( (string) $hoff->coupon_code ); ?>" data-offer-id="<?php echo esc_attr( (string) $hoff->id ); ?>">کپی کد</button>
										</div>
									<?php endif; ?>
									<div class="kq-offer-foot">
										<span class="kq-muted" style="font-size:0.78rem;">اعتبار تا <?php echo esc_html( $hexp ); ?></span>
										<a class="kq-link" style="font-size:0.82rem;" href="<?php echo esc_url( get_permalink( $hpid ) ); ?>">جزئیات ←</a>
									</div>
								</article>
							<?php endforeach; ?>
						</div>
					<?php endif; ?>
					<?php if ( $q->have_posts() ) : ?>
						<div class="kq-grid-3">
							<?php while ( $q->have_posts() ) : $q->the_post(); ?>
								<?php get_template_part( 'template-parts/places/card' ); ?>
							<?php endwhile; wp_reset_postdata(); ?>
						</div>
					<?php endif; ?>
				</div>
			</section>
			<?php
		endif;
	elseif ( 'recent_places' === $key ) :
		$q = new WP_Query(
			array(
				'post_type'      => 'kojaqom_place',
				'post_status'    => 'publish',
				'posts_per_page' => $limit,
				'post__not_in'   => $hidden_place_ids,
				'meta_query'     => array( $physical_clause ),
			)
		);
		if ( $q->have_posts() ) :
			?>
			<section class="kq-section kq-container">
				<div class="kq-section-head">
					<div>
						<h2><?php echo esc_html( (string) $sec['title'] ); ?></h2>
						<p class="kq-muted"><?php echo esc_html( (string) $sec['subtitle'] ); ?></p>
					</div>
				</div>
				<div class="kq-grid-3">
					<?php while ( $q->have_posts() ) : $q->the_post(); ?>
						<?php get_template_part( 'template-parts/places/card' ); ?>
					<?php endwhile; wp_reset_postdata(); ?>
				</div>
			</section>
			<?php
		endif;
	elseif ( 'events' === $key ) :
		$eq = new WP_Query(
			array(
				'post_type'      => 'kojaqom_event',
				'post_status'    => 'publish',
				'posts_per_page' => $limit,
				'meta_query'     => array(
					'kq_ev_date' => array(
						'relation'  => 'OR',
						'kq_ed_val' => array(
							'key'     => '_kojaqom_event_date',
							'compare' => 'EXISTS',
						),
						'kq_ed_nil' => array(
							'key'     => '_kojaqom_event_date',
							'compare' => 'NOT EXISTS',
						),
					),
				),
				'orderby'        => array( 'kq_ed_val' => 'DESC', 'date' => 'DESC' ),
			)
		);
		if ( $eq->have_posts() ) :
			?>
			<section class="kq-section kq-container">
				<div class="kq-section-head">
					<div>
						<h2><?php echo esc_html( (string) $sec['title'] ); ?></h2>
						<p class="kq-muted"><?php echo esc_html( (string) $sec['subtitle'] ); ?></p>
					</div>
					<a class="kq-link" href="<?php echo esc_url( get_post_type_archive_link( 'kojaqom_event' ) ?: home_url( '/events/' ) ); ?>"><?php echo esc_html( kojaqom_ui( 'home', 'events_more_label', 'تقویم کامل رویدادها ←' ) ); ?></a>
				</div>
				<div class="kq-grid-3">
					<?php while ( $eq->have_posts() ) : $eq->the_post();
						$ev_date_lbl = trim( (string) get_post_meta( get_the_ID(), '_kojaqom_event_date_label', true ) );
						$ev_status   = sanitize_key( (string) get_post_meta( get_the_ID(), '_kojaqom_event_status', true ) );
						$ev_st_lbl   = '' !== $ev_status && function_exists( 'kojaqom_label' ) ? kojaqom_label( 'event_status', $ev_status ) : '';
						?>
						<article class="kq-card kq-place-card kq-event-card">
							<div class="kq-card-thumb">
								<a href="<?php the_permalink(); ?>" style="display:block;width:100%;height:100%;">
									<img class="kq-card-img" src="<?php echo esc_url( kojaqom_get_card_image( get_the_ID() ) ); ?>" alt="<?php the_title_attribute(); ?>" loading="lazy" />
								</a>
							</div>
							<div class="kq-card-body">
								<?php if ( '' !== $ev_date_lbl || '' !== $ev_st_lbl ) : ?>
									<div style="display:flex;gap:0.4rem;flex-wrap:wrap;margin-bottom:0.35rem;">
										<?php if ( '' !== $ev_date_lbl ) : ?>
											<span class="kq-badge kq-badge-amber"><?php echo esc_html( $ev_date_lbl ); ?></span>
										<?php endif; ?>
										<?php if ( '' !== $ev_st_lbl ) : ?>
											<span class="kq-badge <?php echo 'ended' === $ev_status ? '' : 'kq-badge-teal'; ?>"><?php echo esc_html( $ev_st_lbl ); ?></span>
										<?php endif; ?>
									</div>
								<?php endif; ?>
								<h3><a href="<?php the_permalink(); ?>"><?php the_title(); ?></a></h3>
								<p class="kq-muted"><?php echo esc_html( wp_trim_words( get_the_excerpt(), 18 ) ); ?></p>
							</div>
						</article>
					<?php endwhile; wp_reset_postdata(); ?>
				</div>
			</section>
			<?php
		endif;
	elseif ( 'banner' === $key ) :
		?>
		<section class="kq-section kq-container">
			<div class="kq-promo-banner">
				<div>
					<h2><?php echo esc_html( kojaqom_ui( 'home', 'banner_title', 'کسب‌وکار یا مجموعه خود را در کجاقم ثبت کنید' ) ); ?></h2>
					<p><?php echo esc_html( kojaqom_ui( 'home', 'banner_description', 'هزاران شهروند و مسافر قم روزانه در کجاقم به دنبال بهترین رستوران‌ها، فروشگاه‌ها و خدمات هستند.' ) ); ?></p>
				</div>
				<div class="kq-promo-actions">
					<a class="kq-btn kq-btn-amber" href="<?php echo esc_url( $submit_url ); ?>"><?php echo esc_html( kojaqom_ui( 'home', 'banner_primary_btn', 'ثبت رایگان کسب‌وکار' ) ); ?></a>
					<a class="kq-btn kq-btn-outline-light" href="<?php echo esc_url( $portal_url ); ?>"><?php echo esc_html( kojaqom_ui( 'home', 'banner_secondary_btn', 'ورود به پنل اصناف' ) ); ?></a>
				</div>
			</div>
		</section>
		<?php
	elseif ( 'neighborhoods' === $key && is_array( $hoods ) && ! empty( $hoods ) ) :
		?>
		<section class="kq-section kq-container">
			<div class="kq-section-head">
				<div>
					<h2><?php echo esc_html( (string) $sec['title'] ); ?></h2>
					<p class="kq-muted"><?php echo esc_html( (string) $sec['subtitle'] ); ?></p>
				</div>
			</div>
			<div class="kq-hood-grid">
				<?php foreach ( array_slice( $hoods, 0, $limit ) as $h ) : ?>
					<a class="kq-hood-card" href="<?php echo esc_url( get_term_link( $h ) ); ?>">
						<strong><?php echo esc_html( $h->name ); ?></strong>
						<?php $h_vis_cnt = function_exists( 'kojaqom_count_visible_places_in_term' ) ? kojaqom_count_visible_places_in_term( (int) $h->term_id, 'place_neighborhood' ) : (int) $h->count; ?>
						<span><?php echo esc_html( number_format_i18n( $h_vis_cnt ) . ' ' . $cnt_suffix ); ?></span>
					</a>
				<?php endforeach; ?>
			</div>
		</section>
		<?php
	elseif ( 'articles' === $key ) :
		$aq = new WP_Query(
			array(
				'post_type'      => 'kojaqom_article',
				'post_status'    => 'publish',
				'posts_per_page' => $limit,
			)
		);
		if ( $aq->have_posts() ) :
			?>
			<section class="kq-section kq-container">
				<div class="kq-section-head">
					<div>
						<h2><?php echo esc_html( (string) $sec['title'] ); ?></h2>
						<p class="kq-muted"><?php echo esc_html( (string) $sec['subtitle'] ); ?></p>
					</div>
					<a class="kq-link" href="<?php echo esc_url( get_post_type_archive_link( 'kojaqom_article' ) ?: home_url( '/guides/' ) ); ?>"><?php echo esc_html( kojaqom_ui( 'home', 'articles_more_label', 'مشاهده مجله شهری ←' ) ); ?></a>
				</div>
				<div class="kq-grid-3">
					<?php while ( $aq->have_posts() ) : $aq->the_post(); ?>
						<article class="kq-card kq-place-card kq-article-card">
							<div class="kq-card-thumb">
								<a href="<?php the_permalink(); ?>" style="display:block;width:100%;height:100%;">
									<img class="kq-card-img" src="<?php echo esc_url( kojaqom_get_card_image( get_the_ID() ) ); ?>" alt="<?php the_title_attribute(); ?>" loading="lazy" />
								</a>
							</div>
							<div class="kq-card-body">
								<h3><a href="<?php the_permalink(); ?>"><?php the_title(); ?></a></h3>
								<p class="kq-muted"><?php echo esc_html( wp_trim_words( get_the_excerpt(), 20 ) ); ?></p>
							</div>
						</article>
					<?php endwhile; wp_reset_postdata(); ?>
				</div>
			</section>
			<?php
		endif;
	elseif ( 'map_teaser' === $key ) :
		?>
		<section class="kq-section kq-container">
			<div class="kq-card kq-map-teaser">
				<div>
					<h2><?php echo esc_html( (string) $sec['title'] ); ?></h2>
					<p class="kq-muted"><?php echo esc_html( (string) $sec['subtitle'] ); ?></p>
					<a class="kq-btn kq-btn-primary" href="<?php echo esc_url( $map_url ); ?>"><?php echo esc_html( kojaqom_ui( 'home', 'map_teaser_btn', 'باز کردن نقشه تمام‌صفحه قم' ) ); ?></a>
				</div>
				<div id="kojaqom-home-map" class="kq-map-canvas" style="height:300px;" data-kojaqom-mini-map></div>
			</div>
		</section>
		<?php
	endif;
endforeach;

get_footer();
