<?php
/**
 * Articles & City Guides Archive Template (`kojaqom_article`) — editable copy from System Management.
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
		<h1><?php echo esc_html( kojaqom_ui( 'events_articles', 'articles_title', 'مجله شهری و راهنماهای گردشگری قم' ) ); ?></h1>
		<p class="kq-muted"><?php echo esc_html( kojaqom_ui( 'events_articles', 'articles_subtitle', 'برنامه‌های سفر، معرفی سوغات اصیل، تاریخ معماری و پیشنهادهای محلی در قم' ) ); ?></p>
	</div>

	<div class="kq-grid-3">
		<?php if ( have_posts() ) : while ( have_posts() ) : the_post(); ?>
			<article class="kq-card kq-place-card kq-article-card">
				<div class="kq-card-thumb">
					<a href="<?php the_permalink(); ?>" style="display:block;width:100%;height:100%;">
						<img class="kq-card-img" src="<?php echo esc_url( kojaqom_get_card_image( get_the_ID() ) ); ?>" alt="<?php the_title_attribute(); ?>" loading="lazy" />
					</a>
				</div>
				<div class="kq-card-body">
					<div class="kq-card-meta"><span><?php echo esc_html( kojaqom_format_post_date( get_the_ID() ) ); ?></span></div>
					<h3><a href="<?php the_permalink(); ?>"><?php the_title(); ?></a></h3>
					<p class="kq-muted"><?php echo esc_html( wp_trim_words( get_the_excerpt(), 22 ) ); ?></p>
				</div>
			</article>
		<?php endwhile; else : ?>
			<p class="kq-muted"><?php echo esc_html( kojaqom_ui( 'events_articles', 'articles_empty', 'مقاله‌ای منتشر نشده است.' ) ); ?></p>
		<?php endif; ?>
	</div>
	<div class="kq-pagination"><?php kojaqom_pagination(); ?></div>
</section>
<?php
get_footer();
