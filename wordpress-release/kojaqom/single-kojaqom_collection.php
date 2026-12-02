<?php
/**
 * Single template for Curated Qom Collection (`kojaqom_collection`).
 *
 * @package KojaQom
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

get_header();

while ( have_posts() ) :
	the_post();
	$cid         = get_the_ID();
	$archive_url = get_post_type_archive_link( 'kojaqom_collection' ) ?: home_url( '/collections/' );
	$c_scope     = (string) ( get_post_meta( $cid, '_kojaqom_collection_scope', true ) ?: 'physical' );
	$c_badge     = trim( (string) get_post_meta( $cid, '_kojaqom_collection_badge', true ) );
	$c_ids_raw   = (string) get_post_meta( $cid, '_kojaqom_collection_place_ids', true );
	$c_ids       = array_values( array_unique( array_filter( array_map( 'absint', explode( ',', $c_ids_raw ) ) ) ) );
	if ( ! empty( $c_ids ) && function_exists( 'kojaqom_get_hidden_or_blocked_place_ids' ) ) {
		$c_ids = array_values( array_diff( $c_ids, kojaqom_get_hidden_or_blocked_place_ids() ) );
	}
	$hoods       = get_the_terms( $cid, 'place_neighborhood' );
	$scope_lbl   = function_exists( 'kojaqom_label' ) ? kojaqom_label( 'collection_scope', $c_scope ) : '';
	$c_cnt_fa    = function_exists( 'kojaqom_fa_digits' ) ? kojaqom_fa_digits( (string) count( $c_ids ) ) : (string) count( $c_ids );

	$places_q = ! empty( $c_ids )
		? new WP_Query(
			array(
				'post_type'      => 'kojaqom_place',
				'post_status'    => 'publish',
				'post__in'       => $c_ids,
				'orderby'        => 'post__in',
				'posts_per_page' => count( $c_ids ),
			)
		)
		: null;
	?>
	<article class="kq-section kq-container">
		<nav class="kq-breadcrumbs" aria-label="مسیر راهنما">
			<a href="<?php echo esc_url( home_url( '/' ) ); ?>">خانه</a>
			<span>/</span>
			<a href="<?php echo esc_url( $archive_url ); ?>">کالکشن‌ها و راهنماهای قم</a>
			<span>/</span>
			<span aria-current="page"><?php the_title(); ?></span>
		</nav>

		<div class="kq-place-hero kq-card" style="margin-bottom:1.75rem;">
			<img class="kq-place-cover" src="<?php echo esc_url( kojaqom_get_card_image( $cid ) ); ?>" alt="<?php the_title_attribute(); ?>" />
			<div class="kq-place-hero-info">
				<div class="kq-badges">
					<?php if ( '' !== $c_badge ) : ?><span class="kq-badge kq-badge-amber"><?php echo esc_html( $c_badge ); ?></span><?php endif; ?>
					<?php if ( '' !== $scope_lbl ) : ?><span class="kq-badge <?php echo 'online' === $c_scope ? 'kq-badge-indigo' : 'kq-badge-teal'; ?>"><?php echo esc_html( $scope_lbl ); ?></span><?php endif; ?>
					<span class="kq-badge"><?php echo esc_html( $c_cnt_fa . ' مکان و کسب‌وکار منتخب' ); ?></span>
				</div>
				<h1><?php the_title(); ?></h1>
				<div class="kq-prose" style="margin-top:0.5rem;"><?php the_content(); ?></div>
				<?php if ( is_array( $hoods ) && ! empty( $hoods ) ) : ?>
					<div class="kq-meta-tags">
						<?php foreach ( $hoods as $h ) : ?>
							<a class="kq-tag" href="<?php echo esc_url( get_term_link( $h ) ); ?>">محله <?php echo esc_html( $h->name ); ?></a>
						<?php endforeach; ?>
					</div>
				<?php endif; ?>
				<div class="kq-action-row">
					<a class="kq-btn kq-btn-outline" href="<?php echo esc_url( $archive_url ); ?>">← مشاهده همه کالکشن‌های قم</a>
					<button type="button" class="kq-btn kq-btn-outline" data-kq-share-btn data-share-title="<?php the_title_attribute(); ?>" data-share-url="<?php echo esc_url( get_permalink( $cid ) ); ?>">اشتراک‌گذاری این راهنما</button>
				</div>
			</div>
		</div>

		<section>
			<div class="kq-section-head">
				<div>
					<h2 style="margin:0 0 0.25rem;">مکان‌ها و کسب‌وکارهای این کالکشن</h2>
					<p class="kq-muted" style="margin:0;">گزیده‌ای از بهترین انتخاب‌های این موضوع در شهر قم</p>
				</div>
			</div>
			<?php if ( $places_q && $places_q->have_posts() ) : ?>
				<div class="kq-grid-3">
					<?php while ( $places_q->have_posts() ) : $places_q->the_post(); ?>
						<?php get_template_part( 'template-parts/places/card' ); ?>
					<?php endwhile; wp_reset_postdata(); ?>
				</div>
			<?php else : ?>
				<div class="kq-card">
					<p class="kq-muted" style="margin:0;">هنوز مکان یا کسب‌وکاری به این کالکشن اضافه نشده است.</p>
				</div>
			<?php endif; ?>
		</section>
	</article>
<?php endwhile; ?>
<?php
get_footer();
