<?php
/**
 * Archive template for Curated Qom Collections (`kojaqom_collection`).
 *
 * @package KojaQom
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

get_header();

$archive_url   = get_post_type_archive_link( 'kojaqom_collection' ) ?: home_url( '/collections/' );
$current_scope = isset( $_GET['collection_scope'] ) ? sanitize_key( wp_unslash( $_GET['collection_scope'] ) ) : '';
if ( ! in_array( $current_scope, array( 'physical', 'online', 'mixed' ), true ) ) {
	$current_scope = '';
}
?>
<section class="kq-section kq-container">
	<div class="kq-card" style="margin-bottom:1.5rem;">
		<span class="kq-badge kq-badge-teal">راهنماها و لیست‌های برگزیده محلی</span>
		<h1 style="margin:0.45rem 0 0.35rem;font-size:1.7rem;">کالکشن‌ها و راهنماهای موضوعی قم</h1>
		<p class="kq-muted" style="margin:0 0 1rem;">فهرست‌های انتخاب‌شده از بهترین کافه‌ها، رستوران‌ها، مسیرهای زائران، جاذبه‌های تاریخی و فروشگاه‌های آنلاین شهر قم</p>
		<div class="kq-dir-switch" style="margin-bottom:0;">
			<a class="kq-dir-tab <?php echo '' === $current_scope ? 'is-active' : ''; ?>" href="<?php echo esc_url( $archive_url ); ?>">همه کالکشن‌ها</a>
			<a class="kq-dir-tab <?php echo 'physical' === $current_scope ? 'is-active' : ''; ?>" href="<?php echo esc_url( add_query_arg( 'collection_scope', 'physical', $archive_url ) ); ?>">مکان‌ها و گردشگری قم</a>
			<a class="kq-dir-tab <?php echo 'online' === $current_scope ? 'is-active' : ''; ?>" href="<?php echo esc_url( add_query_arg( 'collection_scope', 'online', $archive_url ) ); ?>">کسب‌وکارهای آنلاین قم</a>
			<a class="kq-dir-tab <?php echo 'mixed' === $current_scope ? 'is-active' : ''; ?>" href="<?php echo esc_url( add_query_arg( 'collection_scope', 'mixed', $archive_url ) ); ?>">لیست‌های ترکیبی</a>
		</div>
	</div>

	<?php if ( have_posts() ) : ?>
		<div class="kq-grid-3">
			<?php while ( have_posts() ) : the_post();
				$cid       = get_the_ID();
				$c_scope   = (string) ( get_post_meta( $cid, '_kojaqom_collection_scope', true ) ?: 'physical' );
				$c_badge   = trim( (string) get_post_meta( $cid, '_kojaqom_collection_badge', true ) );
				$c_ids_raw = (string) get_post_meta( $cid, '_kojaqom_collection_place_ids', true );
				$c_ids     = array_values( array_unique( array_filter( array_map( 'absint', explode( ',', $c_ids_raw ) ) ) ) );
				if ( ! empty( $c_ids ) && function_exists( 'kojaqom_get_hidden_or_blocked_place_ids' ) ) {
					$c_ids = array_values( array_diff( $c_ids, kojaqom_get_hidden_or_blocked_place_ids() ) );
				}
				$c_cnt     = count( $c_ids );
				$c_cnt_fa  = function_exists( 'kojaqom_fa_digits' ) ? kojaqom_fa_digits( (string) $c_cnt ) : (string) $c_cnt;
				$scope_lbl = function_exists( 'kojaqom_label' ) ? kojaqom_label( 'collection_scope', $c_scope ) : '';
				?>
				<article class="kq-card kq-place-card kq-collection-card">
					<div class="kq-card-thumb">
						<a href="<?php the_permalink(); ?>" style="display:block;width:100%;height:100%;">
							<img class="kq-card-img" src="<?php echo esc_url( kojaqom_get_card_image( $cid ) ); ?>" alt="<?php the_title_attribute(); ?>" loading="lazy" />
						</a>
						<div class="kq-card-overlay-badges">
							<?php if ( '' !== $c_badge ) : ?><span class="kq-badge kq-badge-amber"><?php echo esc_html( $c_badge ); ?></span><?php endif; ?>
							<?php if ( '' !== $scope_lbl ) : ?><span class="kq-badge <?php echo 'online' === $c_scope ? 'kq-badge-indigo' : 'kq-badge-teal'; ?>"><?php echo esc_html( $scope_lbl ); ?></span><?php endif; ?>
						</div>
					</div>
					<div class="kq-card-body">
						<div class="kq-card-meta">
							<span><?php echo esc_html( $c_cnt_fa . ' مکان و کسب‌وکار برگزیده' ); ?></span>
						</div>
						<h3><a href="<?php the_permalink(); ?>"><?php the_title(); ?></a></h3>
						<p class="kq-muted"><?php echo esc_html( wp_trim_words( get_the_excerpt(), 20 ) ); ?></p>
					</div>
				</article>
			<?php endwhile; ?>
		</div>
		<div class="kq-pagination">
			<?php
			the_posts_pagination(
				array(
					'prev_text' => '← قبلی',
					'next_text' => 'بعدی →',
				)
			);
			?>
		</div>
	<?php else : ?>
		<div class="kq-card">
			<p class="kq-muted" style="margin:0;">در حال حاضر کالکشنی در این بخش منتشر نشده است.</p>
		</div>
	<?php endif; ?>
</section>
<?php
get_footer();
