<?php
/**
 * Single Event Detail Template (`kojaqom_event`) — editable copy from System Management.
 *
 * @package KojaQom
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

get_header();

while ( have_posts() ) :
	the_post();
	$eid       = get_the_ID();
	$date_lbl  = (string) get_post_meta( $eid, '_kojaqom_event_date_label', true );
	$time_lbl  = (string) get_post_meta( $eid, '_kojaqom_event_time_label', true );
	$location  = (string) get_post_meta( $eid, '_kojaqom_event_location', true );
	$organizer = (string) get_post_meta( $eid, '_kojaqom_event_organizer', true );
	$price     = (string) get_post_meta( $eid, '_kojaqom_event_price', true );
	$lat       = (float) ( get_post_meta( $eid, '_kojaqom_lat', true ) ?: 34.6416 );
	$lng       = (float) ( get_post_meta( $eid, '_kojaqom_lng', true ) ?: 50.8789 );
	$ev_status = sanitize_key( (string) get_post_meta( $eid, '_kojaqom_event_status', true ) );
	$ev_st_lbl = '' !== $ev_status && function_exists( 'kojaqom_label' ) ? kojaqom_label( 'event_status', $ev_status ) : '';
	?>
	<article class="kq-section kq-container">
		<nav class="kq-breadcrumbs" aria-label="مسیر راهنما">
			<a href="<?php echo esc_url( home_url( '/' ) ); ?>"><?php echo esc_html( kojaqom_ui( 'place_detail', 'breadcrumb_home', 'خانه' ) ); ?></a>
			<span>/</span>
			<a href="<?php echo esc_url( get_post_type_archive_link( 'kojaqom_event' ) ?: home_url( '/events/' ) ); ?>"><?php echo esc_html( kojaqom_ui( 'header', 'nav_events', 'رویدادها' ) ); ?></a>
			<span>/</span>
			<span aria-current="page"><?php the_title(); ?></span>
		</nav>

		<div class="kq-place-hero kq-card">
			<img class="kq-place-cover" src="<?php echo esc_url( kojaqom_get_card_image( $eid ) ); ?>" alt="<?php the_title_attribute(); ?>" />
			<div class="kq-place-hero-info">
				<?php if ( '' !== trim( $date_lbl ) || '' !== $ev_st_lbl ) : ?>
					<div style="display:flex;gap:0.4rem;flex-wrap:wrap;margin-bottom:0.35rem;">
						<?php if ( '' !== trim( $date_lbl ) ) : ?>
							<span class="kq-badge kq-badge-amber"><?php echo esc_html( $date_lbl ); ?></span>
						<?php endif; ?>
						<?php if ( '' !== $ev_st_lbl ) : ?>
							<span class="kq-badge <?php echo 'ended' === $ev_status ? '' : 'kq-badge-teal'; ?>"><?php echo esc_html( $ev_st_lbl ); ?></span>
						<?php endif; ?>
					</div>
				<?php endif; ?>
				<h1><?php the_title(); ?></h1>
				<p class="kq-muted"><?php echo esc_html( get_the_excerpt() ); ?></p>
				<ul class="kq-hours-list">
					<?php if ( $time_lbl ) : ?><li><span><?php echo esc_html( kojaqom_ui( 'events_articles', 'event_time_label', 'ساعت برگزاری' ) ); ?></span><strong><?php echo esc_html( $time_lbl ); ?></strong></li><?php endif; ?>
					<?php if ( $location ) : ?><li><span><?php echo esc_html( kojaqom_ui( 'events_articles', 'event_location_label', 'محل برگزاری' ) ); ?></span><strong><?php echo esc_html( $location ); ?></strong></li><?php endif; ?>
					<?php if ( $organizer ) : ?><li><span><?php echo esc_html( kojaqom_ui( 'events_articles', 'event_organizer_label', 'برگزارکننده' ) ); ?></span><strong><?php echo esc_html( $organizer ); ?></strong></li><?php endif; ?>
					<?php if ( $price ) : ?><li><span><?php echo esc_html( kojaqom_ui( 'events_articles', 'event_price_label', 'شرایط ورود / بلیت' ) ); ?></span><strong><?php echo esc_html( $price ); ?></strong></li><?php endif; ?>
				</ul>
				<div class="kq-action-row">
					<a class="kq-btn kq-btn-outline" target="_blank" rel="noopener noreferrer" href="<?php echo esc_url( 'https://www.google.com/maps/dir/?api=1&destination=' . $lat . ',' . $lng ); ?>"><?php echo esc_html( kojaqom_ui( 'place_detail', 'directions_btn', 'مسیریابی نقشه' ) ); ?></a>
					<a class="kq-btn kq-btn-outline" target="_blank" rel="noopener noreferrer" href="<?php echo esc_url( 'https://neshan.org/maps/routing/car/destination/' . $lat . ',' . $lng ); ?>"><?php echo esc_html( kojaqom_ui( 'place_detail', 'neshan_btn', 'مسیریابی نشان' ) ); ?></a>
					<a class="kq-btn kq-btn-outline" target="_blank" rel="noopener noreferrer" href="<?php echo esc_url( 'https://balad.ir/directions/driving?destination=' . $lng . ',' . $lat ); ?>"><?php echo esc_html( kojaqom_ui( 'place_detail', 'balad_btn', 'مسیریابی بلد' ) ); ?></a>
					<button type="button" class="kq-btn kq-btn-outline" data-kq-share-btn data-share-title="<?php the_title_attribute(); ?>" data-share-url="<?php echo esc_url( get_permalink( $eid ) ); ?>"><?php echo esc_html( kojaqom_ui( 'place_detail', 'share_btn', 'اشتراک‌گذاری' ) ); ?></button>
				</div>
			</div>
		</div>

		<div class="kq-place-layout" style="margin-top:1.5rem;">
			<div class="kq-card kq-prose">
				<h2><?php echo esc_html( kojaqom_ui( 'events_articles', 'event_desc_heading', 'توضیحات کامل رویداد' ) ); ?></h2>
				<?php the_content(); ?>
			</div>
			<aside class="kq-card">
				<h3><?php echo esc_html( kojaqom_ui( 'events_articles', 'event_map_heading', 'موقعیت محل برگزاری' ) ); ?></h3>
				<div id="kojaqom-single-map" class="kq-map-canvas" style="height:260px;" data-lat="<?php echo esc_attr( (string) $lat ); ?>" data-lng="<?php echo esc_attr( (string) $lng ); ?>" data-title="<?php the_title_attribute(); ?>"></div>
			</aside>
		</div>
	</article>
	<?php
endwhile;

get_footer();
