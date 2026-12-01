<?php
/**
 * RTL 404 Not Found Template — editable copy from System Management.
 *
 * @package KojaQom
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

get_header();
?>
<section class="kq-section kq-container">
	<div class="kq-card" style="text-align:center;padding:4rem 2rem;">
		<h1 style="font-size:3rem;margin:0;color:var(--kq-primary);"><?php echo esc_html( kojaqom_ui( 'search_404', 'notfound_code', '۴۰۴' ) ); ?></h1>
		<h2><?php echo esc_html( kojaqom_ui( 'search_404', 'notfound_title', 'صفحه مورد نظر در کجاقم پیدا نشد' ) ); ?></h2>
		<p class="kq-muted"><?php echo esc_html( kojaqom_ui( 'search_404', 'notfound_desc', 'ممکن است نشانی صفحه تغییر کرده باشد یا مکان مورد نظر حذف شده باشد.' ) ); ?></p>
		<div class="kq-action-row" style="justify-content:center;margin-top:1.5rem;">
			<a class="kq-btn kq-btn-primary" href="<?php echo esc_url( home_url( '/' ) ); ?>"><?php echo esc_html( kojaqom_ui( 'search_404', 'notfound_home_btn', 'بازگشت به صفحه نخست' ) ); ?></a>
			<a class="kq-btn kq-btn-outline" href="<?php echo esc_url( get_post_type_archive_link( 'kojaqom_place' ) ?: home_url( '/places/' ) ); ?>"><?php echo esc_html( kojaqom_ui( 'search_404', 'notfound_explore_btn', 'کاوش مکان‌های قم' ) ); ?></a>
		</div>
	</div>
</section>
<?php
get_footer();
