<?php
/**
 * Explore Places Archive Template (`kojaqom_place`) — fully editable from System Management.
 *
 * @package KojaQom
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

get_header();
global $wp_query;
$places_url = get_post_type_archive_link( 'kojaqom_place' ) ?: home_url( '/places/' );
$online_url = function_exists( 'kojaqom_get_page_url' ) ? kojaqom_get_page_url( 'online_businesses', 'online-businesses' ) : home_url( '/online-businesses/' );
?>
<section class="kq-section kq-container">
	<div class="kq-dir-switch" role="tablist" aria-label="انتخاب بخش">
		<a class="kq-dir-tab is-active" href="<?php echo esc_url( $places_url ); ?>" aria-current="page">مکان‌ها و کسب‌وکارهای حضوری قم</a>
		<a class="kq-dir-tab" href="<?php echo esc_url( $online_url ); ?>">کسب‌وکارهای آنلاین قم</a>
	</div>

	<div class="kq-page-header">
		<h1><?php echo esc_html( kojaqom_ui( 'explore', 'page_title', 'کاوش مکان‌ها و کسب‌وکارهای شهر قم' ) ); ?></h1>
		<p class="kq-muted">
			<?php echo esc_html( kojaqom_ui( 'explore', 'results_prefix', 'مجموع نتایج یافت‌شده:' ) ); ?>
			<?php echo esc_html( number_format_i18n( (int) $wp_query->found_posts ) ); ?>
			<?php echo esc_html( kojaqom_ui( 'explore', 'results_suffix', 'مکان' ) ); ?>
		</p>
	</div>

	<?php get_template_part( 'template-parts/places/filter-bar' ); ?>

	<?php if ( have_posts() ) : ?>
		<div class="kq-grid-3">
			<?php while ( have_posts() ) : the_post(); ?>
				<?php get_template_part( 'template-parts/places/card' ); ?>
			<?php endwhile; ?>
		</div>
		<div class="kq-pagination"><?php kojaqom_pagination(); ?></div>
	<?php else : ?>
		<div class="kq-card">
			<h3><?php echo esc_html( kojaqom_ui( 'explore', 'empty_title', 'مکانی با این فیلترها پیدا نشد' ) ); ?></h3>
			<p class="kq-muted"><?php echo esc_html( kojaqom_ui( 'explore', 'empty_desc', 'فیلترها را ساده‌تر کنید یا دسته‌بندی دیگری را انتخاب نمایید.' ) ); ?></p>
			<a class="kq-btn kq-btn-primary" href="<?php echo esc_url( get_post_type_archive_link( 'kojaqom_place' ) ?: home_url( '/places/' ) ); ?>"><?php echo esc_html( kojaqom_ui( 'explore', 'reset_btn', 'پاک‌سازی فیلترها' ) ); ?></a>
		</div>
	<?php endif; ?>
</section>
<?php
get_footer();
