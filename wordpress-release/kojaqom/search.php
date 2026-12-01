<?php
/**
 * Global Search Results Template — editable copy from System Management.
 *
 * @package KojaQom
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

get_header();
?>
<section class="kq-section kq-container">
	<div class="kq-page-header">
		<h1><?php echo esc_html( kojaqom_ui( 'search_404', 'search_title_prefix', 'نتایج جستجو برای:' ) ); ?> «<?php echo esc_html( get_search_query() ); ?>»</h1>
	</div>

	<div class="kq-grid-3">
		<?php if ( have_posts() ) : while ( have_posts() ) : the_post(); ?>
			<?php if ( 'kojaqom_place' === get_post_type() ) : ?>
				<?php get_template_part( 'template-parts/places/card' ); ?>
			<?php else : ?>
				<article class="kq-card">
					<div class="kq-card-body">
						<h3><a href="<?php the_permalink(); ?>"><?php the_title(); ?></a></h3>
						<p class="kq-muted"><?php echo esc_html( wp_trim_words( get_the_excerpt(), 20 ) ); ?></p>
					</div>
				</article>
			<?php endif; ?>
		<?php endwhile; else : ?>
			<div class="kq-card">
				<p class="kq-muted"><?php echo esc_html( kojaqom_ui( 'search_404', 'search_empty_text', 'نتیجه‌ای برای عبارت مورد نظر یافت نشد.' ) ); ?></p>
			</div>
		<?php endif; ?>
	</div>
	<div class="kq-pagination"><?php kojaqom_pagination(); ?></div>
</section>
<?php
get_footer();
