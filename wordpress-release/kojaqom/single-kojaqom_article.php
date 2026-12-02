<?php
/**
 * Single Article / City Guide Template (`kojaqom_article`) — editable copy from System Management.
 *
 * @package KojaQom
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

get_header();

while ( have_posts() ) :
	the_post();
	?>
	<article class="kq-section kq-container kq-article-shell">
		<nav class="kq-breadcrumbs" aria-label="مسیر راهنما">
			<a href="<?php echo esc_url( home_url( '/' ) ); ?>"><?php echo esc_html( kojaqom_ui( 'place_detail', 'breadcrumb_home', 'خانه' ) ); ?></a>
			<span>/</span>
			<a href="<?php echo esc_url( get_post_type_archive_link( 'kojaqom_article' ) ?: home_url( '/guides/' ) ); ?>"><?php echo esc_html( kojaqom_ui( 'header', 'nav_articles', 'مجله شهری' ) ); ?></a>
			<span>/</span>
			<span aria-current="page"><?php the_title(); ?></span>
		</nav>
		<div class="kq-card">
			<div style="display:flex;justify-content:space-between;align-items:center;gap:0.75rem;flex-wrap:wrap;">
				<span class="kq-badge kq-badge-teal"><?php echo esc_html( kojaqom_ui( 'events_articles', 'article_badge', 'راهنمای شهری قم' ) ); ?></span>
				<button type="button" class="kq-btn kq-btn-outline" data-kq-share-btn data-share-title="<?php the_title_attribute(); ?>" data-share-url="<?php echo esc_url( get_permalink() ); ?>"><?php echo esc_html( kojaqom_ui( 'place_detail', 'share_btn', 'اشتراک‌گذاری' ) ); ?></button>
			</div>
			<h1><?php the_title(); ?></h1>
			<p class="kq-muted">
				<?php echo esc_html( kojaqom_ui( 'events_articles', 'article_author_label', 'نویسنده:' ) ); ?> <?php the_author(); ?>
				—
				<?php echo esc_html( kojaqom_ui( 'events_articles', 'article_date_label', 'تاریخ انتشار:' ) ); ?> <?php echo esc_html( kojaqom_format_post_date( get_the_ID() ) ); ?>
			</p>
			<img class="kq-article-cover" src="<?php echo esc_url( kojaqom_get_card_image( get_the_ID() ) ); ?>" alt="<?php the_title_attribute(); ?>" />
			<div class="kq-prose"><?php the_content(); ?></div>
		</div>

		<?php
		$linked_place_ids = function_exists( 'kojaqom_get_places_linked_to_article' )
			? kojaqom_get_places_linked_to_article( (int) get_the_ID(), 6 )
			: array();
		if ( ! empty( $linked_place_ids ) ) :
			$lp_query = new WP_Query(
				array(
					'post_type'      => 'kojaqom_place',
					'post_status'    => 'publish',
					'post__in'       => $linked_place_ids,
					'orderby'        => 'post__in',
					'posts_per_page' => count( $linked_place_ids ),
				)
			);
			if ( $lp_query->have_posts() ) :
				?>
				<section class="kq-section" style="padding-bottom:0;">
					<div class="kq-section-head">
						<div>
							<h2>کسب‌وکارها و مکان‌های مرتبط با این مطلب</h2>
							<p class="kq-muted">مجموعه‌ها و کسب‌وکارهای معرفی‌شده در این راهنمای شهری قم</p>
						</div>
					</div>
					<div class="kq-grid-3">
						<?php while ( $lp_query->have_posts() ) : $lp_query->the_post(); ?>
							<?php get_template_part( 'template-parts/places/card' ); ?>
						<?php endwhile; wp_reset_postdata(); ?>
					</div>
				</section>
				<?php
			endif;
		endif;
		?>
	</article>
	<?php
endwhile;

get_footer();
