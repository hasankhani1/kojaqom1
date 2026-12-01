<?php
/**
 * Taxonomy Archive: Qom Neighborhood Guide (`place_neighborhood`) — editable copy from System Management.
 *
 * @package KojaQom
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

get_header();
$term = get_queried_object();
?>
<section class="kq-section kq-container">
	<nav class="kq-breadcrumbs" aria-label="مسیر راهنما">
		<a href="<?php echo esc_url( home_url( '/' ) ); ?>"><?php echo esc_html( kojaqom_ui( 'place_detail', 'breadcrumb_home', 'خانه' ) ); ?></a>
		<span>/</span>
		<a href="<?php echo esc_url( get_post_type_archive_link( 'kojaqom_place' ) ?: home_url( '/places/' ) ); ?>"><?php echo esc_html( kojaqom_ui( 'place_detail', 'breadcrumb_places', 'مکان‌های قم' ) ); ?></a>
		<span>/</span>
		<span aria-current="page"><?php echo esc_html( kojaqom_ui( 'taxonomies', 'hood_title_prefix', 'محله' ) ); ?> <?php single_term_title(); ?></span>
	</nav>
	<div class="kq-card kq-page-header" style="margin-bottom:2rem;">
		<span class="kq-badge kq-badge-teal"><?php echo esc_html( kojaqom_ui( 'taxonomies', 'hood_badge', 'راهنمای محله‌های قم' ) ); ?></span>
		<h1><?php echo esc_html( kojaqom_ui( 'taxonomies', 'hood_title_prefix', 'محله' ) ); ?> <?php single_term_title(); ?></h1>
		<?php if ( $term instanceof WP_Term && '' !== trim( $term->description ) ) : ?>
			<p class="kq-muted"><?php echo esc_html( $term->description ); ?></p>
		<?php endif; ?>
	</div>

	<div class="kq-grid-3">
		<?php if ( have_posts() ) : while ( have_posts() ) : the_post(); ?>
			<?php get_template_part( 'template-parts/places/card' ); ?>
		<?php endwhile; else : ?>
			<p class="kq-muted"><?php echo esc_html( kojaqom_ui( 'taxonomies', 'hood_empty_text', 'هنوز مکانی برای این محله ثبت نشده است.' ) ); ?></p>
		<?php endif; ?>
	</div>
	<div class="kq-pagination"><?php kojaqom_pagination(); ?></div>
</section>
<?php
get_footer();
