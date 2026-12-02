<?php
/**
 * Reusable Place Card component with interactive Bookmark button (editable badges from System Management).
 *
 * @package KojaQom
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

$pid            = get_the_ID();
$place_type     = (string) ( get_post_meta( $pid, '_kojaqom_place_type', true ) ?: 'business' );
$is_online      = ( 'online_business' === $place_type );
$delivery_scope = (string) get_post_meta( $pid, '_kojaqom_delivery_scope', true );
$rating         = (float) get_post_meta( $pid, '_kojaqom_rating', true );
$is_promo       = (bool) get_post_meta( $pid, '_kojaqom_is_promoted', true );
$open_now       = function_exists( 'kojaqom_is_place_open_now' ) ? kojaqom_is_place_open_now( $pid ) : true;
$hoods          = get_the_terms( $pid, 'place_neighborhood' );
$hood           = is_array( $hoods ) && ! empty( $hoods )
	? $hoods[0]->name
	: ( $is_online ? ( ( '' !== $delivery_scope && function_exists( 'kojaqom_label' ) ) ? kojaqom_label( 'delivery_scope', $delivery_scope ) : 'کسب‌وکار آنلاین قم' ) : 'قم' );
$comments_count = (int) get_comments_number( $pid );
$comments_label = function_exists( 'kojaqom_fa_digits' )
	? kojaqom_fa_digits( number_format_i18n( $comments_count ) )
	: number_format_i18n( $comments_count );
$active_offers  = function_exists( 'kojaqom_get_active_offers_for_place' ) ? kojaqom_get_active_offers_for_place( $pid, 1 ) : array();
$ticks_html     = function_exists( 'kojaqom_render_place_ticks_html' ) ? kojaqom_render_place_ticks_html( $pid, 'sm' ) : '';
?>
<article class="kq-card kq-place-card">
	<div class="kq-card-thumb">
		<a href="<?php the_permalink(); ?>" style="display:block;width:100%;height:100%;">
			<img class="kq-card-img" src="<?php echo esc_url( kojaqom_get_card_image( $pid ) ); ?>" alt="<?php the_title_attribute(); ?>" loading="lazy" />
		</a>
		<div class="kq-card-overlay-badges">
			<?php if ( $is_promo ) : ?><span class="kq-badge kq-badge-amber"><?php echo esc_html( kojaqom_ui( 'explore', 'card_vip_badge', 'VIP' ) ); ?></span><?php endif; ?>
			<?php if ( $is_online ) : ?><span class="kq-badge kq-badge-indigo"><?php echo esc_html( kojaqom_ui( 'explore', 'card_online_badge', 'آنلاین' ) ); ?></span><?php endif; ?>
			<?php if ( ! empty( $active_offers ) ) : ?><span class="kq-badge kq-badge-rose">🏷 <?php echo esc_html( (string) $active_offers[0]->discount_label ); ?></span><?php endif; ?>
			<span class="kq-badge <?php echo $open_now ? 'kq-badge-teal' : ''; ?>"><?php echo esc_html( $open_now ? kojaqom_ui( 'explore', 'card_open_badge', 'باز' ) : kojaqom_ui( 'explore', 'card_closed_badge', 'بسته' ) ); ?></span>
		</div>
		<button type="button" class="kq-bm-btn" data-kq-bookmark-btn="<?php echo esc_attr( (string) $pid ); ?>" aria-label="<?php echo esc_attr( kojaqom_ui( 'place_detail', 'bookmark_btn', 'نشان کردن' ) ); ?>">♡</button>
	</div>
	<div class="kq-card-body">
		<div class="kq-card-meta">
			<span><?php echo esc_html( $hood ); ?></span>
			<div class="kq-card-stats">
				<?php if ( $comments_count > 0 ) : ?>
					<span class="kq-card-comments" title="<?php echo esc_attr( sprintf( '%s دیدگاه ثبت‌شده', $comments_label ) ); ?>" aria-label="<?php echo esc_attr( sprintf( '%s دیدگاه', $comments_label ) ); ?>">
						<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path></svg>
						<span><?php echo esc_html( $comments_label ); ?></span>
					</span>
				<?php endif; ?>
				<?php if ( $rating >= 1.0 ) : ?>
					<strong class="kq-rating">★ <?php echo esc_html( number_format( $rating, 1 ) ); ?></strong>
				<?php elseif ( 0 === $comments_count ) : ?>
					<span class="kq-badge"><?php echo esc_html( kojaqom_ui( 'explore', 'card_new_badge', 'جدید' ) ); ?></span>
				<?php endif; ?>
			</div>
		</div>
		<h3 class="kq-title-with-ticks"><a href="<?php the_permalink(); ?>"><?php the_title(); ?></a><?php echo $ticks_html; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?></h3>
		<p class="kq-muted"><?php echo esc_html( wp_trim_words( get_the_excerpt(), 16 ) ); ?></p>
	</div>
</article>
