<?php
/**
 * Taxonomy Archive: Place Category (`place_category`) — editable copy from System Management.
 *
 * @package KojaQom
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

get_header();
$term = get_queried_object();
$subs = ( $term instanceof WP_Term )
	? get_terms( array( 'taxonomy' => 'place_category', 'parent' => $term->term_id, 'hide_empty' => false ) )
	: array();
?>
<section class="kq-section kq-container">
	<nav class="kq-breadcrumbs" aria-label="مسیر راهنما">
		<a href="<?php echo esc_url( home_url( '/' ) ); ?>"><?php echo esc_html( kojaqom_ui( 'place_detail', 'breadcrumb_home', 'خانه' ) ); ?></a>
		<span>/</span>
		<a href="<?php echo esc_url( get_post_type_archive_link( 'kojaqom_place' ) ?: home_url( '/places/' ) ); ?>"><?php echo esc_html( kojaqom_ui( 'place_detail', 'breadcrumb_places', 'مکان‌های قم' ) ); ?></a>
		<span>/</span>
		<span aria-current="page"><?php single_term_title(); ?></span>
	</nav>
	<div class="kq-page-header">
		<h1><?php single_term_title(); ?></h1>
		<?php if ( $term instanceof WP_Term && '' !== trim( $term->description ) ) : ?>
			<p class="kq-muted"><?php echo esc_html( $term->description ); ?></p>
		<?php endif; ?>

		<?php if ( is_array( $subs ) && ! empty( $subs ) ) : ?>
			<div class="kq-meta-tags" style="margin-top:1rem;">
				<?php foreach ( $subs as $sub ) : ?>
					<a class="kq-tag" href="<?php echo esc_url( get_term_link( $sub ) ); ?>"><?php echo esc_html( $sub->name ); ?></a>
				<?php endforeach; ?>
			</div>
		<?php endif; ?>
	</div>

	<div class="kq-grid-3">
		<?php if ( have_posts() ) : while ( have_posts() ) : the_post(); ?>
			<?php get_template_part( 'template-parts/places/card' ); ?>
		<?php endwhile; else : ?>
			<p class="kq-muted"><?php echo esc_html( kojaqom_ui( 'taxonomies', 'cat_empty_text', 'مکانی در این دسته‌بندی ثبت نشده است.' ) ); ?></p>
		<?php endif; ?>
	</div>
	<div class="kq-pagination"><?php kojaqom_pagination(); ?></div>
</section>
<?php
get_footer();
