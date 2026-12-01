<?php
/**
 * Events Archive Template (`kojaqom_event`) — editable copy from System Management.
 *
 * @package KojaQom
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

get_header();
?>
<?php
$active_status = isset( $_GET['event_status'] ) ? sanitize_key( wp_unslash( $_GET['event_status'] ) ) : '';
$events_base   = get_post_type_archive_link( 'kojaqom_event' ) ?: home_url( '/events/' );
$status_tabs   = array(
	''         => 'همه رویدادها',
	'upcoming' => 'پیش‌رو',
	'ongoing'  => 'در حال برگزاری',
	'ended'    => 'پایان‌یافته',
);
?>
<section class="kq-section kq-container">
	<div class="kq-page-header">
		<h1><?php echo esc_html( kojaqom_ui( 'events_articles', 'events_title', 'رویدادها و جشنواره‌های شهری قم' ) ); ?></h1>
		<p class="kq-muted"><?php echo esc_html( kojaqom_ui( 'events_articles', 'events_subtitle', 'تقویم برنامه‌های فرهنگی، هنری، طبیعت‌گردی و نمایشگاه‌های استان قم' ) ); ?></p>
	</div>

	<div class="kq-action-row" style="margin:0 0 1.25rem;">
		<?php foreach ( $status_tabs as $st_key => $st_lbl ) :
			$tab_url = '' === $st_key ? $events_base : add_query_arg( 'event_status', $st_key, $events_base );
			?>
			<a class="kq-btn <?php echo $active_status === $st_key ? 'kq-btn-primary' : 'kq-btn-outline'; ?>" href="<?php echo esc_url( $tab_url ); ?>"><?php echo esc_html( $st_lbl ); ?></a>
		<?php endforeach; ?>
	</div>

	<div class="kq-grid-3">
		<?php if ( have_posts() ) : while ( have_posts() ) : the_post();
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
					<p class="kq-muted"><?php echo esc_html( wp_trim_words( get_the_excerpt(), 20 ) ); ?></p>
					<div class="kq-card-meta">
						<span><?php echo esc_html( (string) get_post_meta( get_the_ID(), '_kojaqom_event_location', true ) ); ?></span>
						<strong><?php echo esc_html( (string) get_post_meta( get_the_ID(), '_kojaqom_event_price', true ) ); ?></strong>
					</div>
				</div>
			</article>
		<?php endwhile; else : ?>
			<p class="kq-muted"><?php echo esc_html( kojaqom_ui( 'events_articles', 'events_empty', 'در حال حاضر رویدادی ثبت نشده است.' ) ); ?></p>
		<?php endif; ?>
	</div>
	<div class="kq-pagination"><?php kojaqom_pagination(); ?></div>
</section>
<?php
get_footer();
