<?php
/**
 * Mandatory WordPress fallback index.php template.
 *
 * @package KojaQom
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

get_header();
?>
<section class="kq-section kq-container">
	<div class="kq-grid-3">
		<?php if ( have_posts() ) : while ( have_posts() ) : the_post(); ?>
			<article class="kq-card">
				<div class="kq-card-body">
					<h3><a href="<?php the_permalink(); ?>"><?php the_title(); ?></a></h3>
					<p class="kq-muted"><?php echo esc_html( wp_trim_words( get_the_excerpt(), 22 ) ); ?></p>
				</div>
			</article>
		<?php endwhile; else : ?>
			<p class="kq-muted">محتوایی برای نمایش وجود ندارد.</p>
		<?php endif; ?>
	</div>
	<div class="kq-pagination"><?php the_posts_pagination(); ?></div>
</section>
<?php
get_footer();
