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

$search_q     = get_search_query();
$active_ptype = isset( $_GET['post_type'] ) ? sanitize_key( wp_unslash( $_GET['post_type'] ) ) : '';
$allowed_tabs = array(
	''                   => 'همه نتایج',
	'kojaqom_place'      => 'مکان‌ها و کسب‌وکارها',
	'kojaqom_collection' => 'کالکشن‌ها و راهنماها',
	'kojaqom_event'      => 'رویدادها',
	'kojaqom_article'    => 'مجله شهری',
);
if ( ! array_key_exists( $active_ptype, $allowed_tabs ) ) {
	$active_ptype = '';
}
$type_labels = array(
	'kojaqom_collection' => 'کالکشن قم',
	'kojaqom_event'      => 'رویداد قم',
	'kojaqom_article'    => 'مجله شهری',
	'post'               => 'وبلاگ',
);
?>
<section class="kq-section kq-container">
	<div class="kq-card" style="margin-bottom:1.25rem;">
		<h1 style="margin:0 0 0.75rem;font-size:1.5rem;">
			<?php echo esc_html( kojaqom_ui( 'search_404', 'search_title_prefix', 'نتایج جستجو برای:' ) ); ?>
			<?php if ( '' !== trim( $search_q ) ) : ?>
				«<?php echo esc_html( $search_q ); ?>»
			<?php endif; ?>
		</h1>
		<form method="get" action="<?php echo esc_url( home_url( '/' ) ); ?>" class="kq-search-bar-form">
			<input type="search" name="s" class="kq-input" value="<?php echo esc_attr( $search_q ); ?>" placeholder="عبارت مورد نظر را در مکان‌ها، کالکشن‌ها، رویدادها و مجله جستجو کنید..." />
			<?php if ( '' !== $active_ptype ) : ?>
				<input type="hidden" name="post_type" value="<?php echo esc_attr( $active_ptype ); ?>" />
			<?php endif; ?>
			<button type="submit" class="kq-btn kq-btn-primary">جستجو</button>
		</form>
		<div class="kq-dir-switch" style="margin-top:0.85rem;margin-bottom:0;" role="navigation" aria-label="فیلتر نوع محتوا">
			<?php foreach ( $allowed_tabs as $pt_key => $pt_label ) :
				$tab_args = array( 's' => $search_q );
				if ( '' !== $pt_key ) {
					$tab_args['post_type'] = $pt_key;
				}
				?>
				<a class="kq-dir-tab <?php echo $active_ptype === $pt_key ? 'is-active' : ''; ?>" href="<?php echo esc_url( add_query_arg( $tab_args, home_url( '/' ) ) ); ?>"><?php echo esc_html( $pt_label ); ?></a>
			<?php endforeach; ?>
		</div>
	</div>

	<div class="kq-grid-3">
		<?php if ( have_posts() ) : while ( have_posts() ) : the_post(); ?>
			<?php if ( 'kojaqom_place' === get_post_type() ) : ?>
				<?php get_template_part( 'template-parts/places/card' ); ?>
			<?php else : ?>
				<?php $pt_curr = get_post_type(); ?>
				<article class="kq-card">
					<div class="kq-card-body">
						<?php if ( isset( $type_labels[ $pt_curr ] ) ) : ?>
							<span class="kq-badge kq-badge-teal" style="margin-bottom:0.4rem;"><?php echo esc_html( $type_labels[ $pt_curr ] ); ?></span>
						<?php endif; ?>
						<h3 style="margin:0.2rem 0 0.45rem;"><a href="<?php the_permalink(); ?>"><?php the_title(); ?></a></h3>
						<p class="kq-muted"><?php echo esc_html( wp_trim_words( get_the_excerpt(), 20 ) ); ?></p>
						<a class="kq-link" style="font-size:0.86rem;" href="<?php the_permalink(); ?>">مشاهده جزئیات ←</a>
					</div>
				</article>
			<?php endif; ?>
		<?php endwhile; else : ?>
			<div class="kq-card" style="grid-column:1 / -1;">
				<p class="kq-muted" style="margin:0;"><?php echo esc_html( kojaqom_ui( 'search_404', 'search_empty_text', 'نتیجه‌ای برای عبارت مورد نظر یافت نشد.' ) ); ?></p>
			</div>
		<?php endif; ?>
	</div>
	<div class="kq-pagination"><?php kojaqom_pagination(); ?></div>
</section>
<?php
get_footer();
