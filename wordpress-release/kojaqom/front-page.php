<?php
/**
 * Dynamic 10-Section Homepage for KojaQom Theme (v1.2.0 — 100% editable from System Management).
 *
 * @package KojaQom
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

get_header();

$sections    = function_exists( 'kojaqom_get_homepage_sections' ) ? kojaqom_get_homepage_sections() : array();
$explore_url = get_post_type_archive_link( 'kojaqom_place' ) ?: home_url( '/places/' );
$map_url     = function_exists( 'kojaqom_get_page_url' ) ? kojaqom_get_page_url( 'map', 'qom-map' ) : home_url( '/qom-map/' );
$submit_url  = function_exists( 'kojaqom_get_page_url' ) ? kojaqom_get_page_url( 'submit_place', 'submit-place' ) : home_url( '/submit-place/' );
$portal_url  = function_exists( 'kojaqom_get_page_url' ) ? kojaqom_get_page_url( 'business_portal', 'business-portal' ) : home_url( '/business-portal/' );
$hero_img    = kojaqom_resolve_theme_image( kojaqom_ui( 'home', 'hero_image', 'hero_qom_skyline_1794248980296.jpg' ) );
$cats        = get_terms( array( 'taxonomy' => 'place_category', 'parent' => 0, 'hide_empty' => false ) );
$hoods       = get_terms( array( 'taxonomy' => 'place_neighborhood', 'hide_empty' => false ) );
$cnt_suffix  = kojaqom_ui( 'home', 'count_suffix', 'مکان' );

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
						<span class="kq-badge"><?php echo esc_html( number_format_i18n( (int) $c->count ) . ' ' . $cnt_suffix ); ?></span>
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
				'meta_query'     => array( array( 'key' => '_kojaqom_is_featured', 'value' => '1' ) ),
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
	elseif ( 'special_offers' === $key ) :
		$q = new WP_Query(
			array(
				'post_type'      => 'kojaqom_place',
				'post_status'    => 'publish',
				'posts_per_page' => $limit,
				'meta_query'     => array( array( 'key' => '_kojaqom_is_promoted', 'value' => '1' ) ),
			)
		);
		if ( $q->have_posts() ) :
			?>
			<section class="kq-section kq-section-tint">
				<div class="kq-container">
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
						<span><?php echo esc_html( number_format_i18n( (int) $h->count ) . ' ' . $cnt_suffix ); ?></span>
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
