<?php
/**
 * Multi-filter search bar for Explore places archive (fully editable from System Management).
 * Supports keyword, category, neighborhood, place type, amenity, price level, VIP-only, and sort.
 *
 * @package KojaQom
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

$cats      = get_terms( array( 'taxonomy' => 'place_category', 'parent' => 0, 'hide_empty' => false ) );
$hoods     = get_terms( array( 'taxonomy' => 'place_neighborhood', 'hide_empty' => false ) );
$amenities = get_terms( array( 'taxonomy' => 'place_amenity', 'hide_empty' => false ) );

$q_val        = isset( $_GET['q'] ) ? sanitize_text_field( wp_unslash( $_GET['q'] ) ) : '';
$cat_val      = isset( $_GET['place_cat'] )
	? sanitize_title( wp_unslash( $_GET['place_cat'] ) )
	: ( isset( $_GET['category'] ) ? sanitize_title( wp_unslash( $_GET['category'] ) ) : '' );
$hood_val     = isset( $_GET['neighborhood'] ) ? sanitize_title( wp_unslash( $_GET['neighborhood'] ) ) : '';
$type_val     = isset( $_GET['place_type'] ) ? sanitize_key( wp_unslash( $_GET['place_type'] ) ) : '';
$amenity_val  = isset( $_GET['amenity'] ) ? sanitize_title( wp_unslash( $_GET['amenity'] ) ) : '';
$price_val    = isset( $_GET['price'] ) ? sanitize_key( wp_unslash( $_GET['price'] ) ) : '';
$promoted_val  = ! empty( $_GET['promoted'] );
$open_now_val  = ! empty( $_GET['open_now'] );
$has_offer_val = ! empty( $_GET['has_offer'] );
$verified_val  = ! empty( $_GET['verified'] );
$sort_val      = isset( $_GET['sort'] ) ? sanitize_key( wp_unslash( $_GET['sort'] ) ) : 'featured';
?>
<form class="kq-filter-bar kq-card" method="get" action="<?php echo esc_url( get_post_type_archive_link( 'kojaqom_place' ) ?: home_url( '/places/' ) ); ?>">
	<input type="search" name="q" class="kq-input" value="<?php echo esc_attr( $q_val ); ?>" placeholder="<?php echo esc_attr( kojaqom_ui( 'explore', 'search_placeholder', 'جستجوی نام مکان، کافه، محله...' ) ); ?>" />

	<select name="place_cat" class="kq-select">
		<option value=""><?php echo esc_html( kojaqom_ui( 'explore', 'all_cats_label', 'همه دسته‌بندی‌ها' ) ); ?></option>
		<?php if ( is_array( $cats ) ) : foreach ( $cats as $c ) : ?>
			<option value="<?php echo esc_attr( $c->slug ); ?>" <?php selected( $cat_val, $c->slug ); ?>><?php echo esc_html( $c->name ); ?></option>
		<?php endforeach; endif; ?>
	</select>

	<select name="neighborhood" class="kq-select">
		<option value=""><?php echo esc_html( kojaqom_ui( 'explore', 'all_hoods_label', 'همه محله‌ها' ) ); ?></option>
		<?php if ( is_array( $hoods ) ) : foreach ( $hoods as $h ) : ?>
			<option value="<?php echo esc_attr( $h->slug ); ?>" <?php selected( $hood_val, $h->slug ); ?>><?php echo esc_html( $h->name ); ?></option>
		<?php endforeach; endif; ?>
	</select>

	<select name="place_type" class="kq-select">
		<option value=""><?php echo esc_html( kojaqom_ui( 'explore', 'all_types_label', 'همه انواع مکان' ) ); ?></option>
		<option value="business" <?php selected( $type_val, 'business' ); ?>><?php echo esc_html( kojaqom_ui( 'explore', 'type_business', 'کسب‌وکار و فروشگاه' ) ); ?></option>
		<option value="landmark" <?php selected( $type_val, 'landmark' ); ?>><?php echo esc_html( kojaqom_ui( 'explore', 'type_landmark', 'جاذبه تاریخی و گردشگری' ) ); ?></option>
		<option value="service" <?php selected( $type_val, 'service' ); ?>><?php echo esc_html( kojaqom_ui( 'explore', 'type_service', 'خدمات شهری و اقامت' ) ); ?></option>
	</select>

	<?php if ( is_array( $amenities ) && ! empty( $amenities ) ) : ?>
		<select name="amenity" class="kq-select">
			<option value=""><?php echo esc_html( kojaqom_ui( 'explore', 'all_amenities_label', 'همه امکانات' ) ); ?></option>
			<?php foreach ( $amenities as $am ) : ?>
				<option value="<?php echo esc_attr( $am->slug ); ?>" <?php selected( $amenity_val, $am->slug ); ?>><?php echo esc_html( $am->name ); ?></option>
			<?php endforeach; ?>
		</select>
	<?php endif; ?>

	<select name="price" class="kq-select">
		<option value=""><?php echo esc_html( kojaqom_ui( 'explore', 'all_prices_label', 'همه سطوح قیمت' ) ); ?></option>
		<option value="economic" <?php selected( $price_val, 'economic' ); ?>><?php echo esc_html( kojaqom_ui( 'explore', 'price_economic', 'اقتصادی' ) ); ?></option>
		<option value="moderate" <?php selected( $price_val, 'moderate' ); ?>><?php echo esc_html( kojaqom_ui( 'explore', 'price_moderate', 'متوسط' ) ); ?></option>
		<option value="upscale" <?php selected( $price_val, 'upscale' ); ?>><?php echo esc_html( kojaqom_ui( 'explore', 'price_upscale', 'ویژه' ) ); ?></option>
		<option value="luxury" <?php selected( $price_val, 'luxury' ); ?>><?php echo esc_html( kojaqom_ui( 'explore', 'price_luxury', 'لوکس' ) ); ?></option>
	</select>

	<select name="sort" class="kq-select">
		<option value="featured" <?php selected( $sort_val, 'featured' ); ?>><?php echo esc_html( kojaqom_ui( 'explore', 'sort_featured', 'برگزیده‌ها' ) ); ?></option>
		<option value="rating" <?php selected( $sort_val, 'rating' ); ?>><?php echo esc_html( kojaqom_ui( 'explore', 'sort_rating', 'بالاترین امتیاز' ) ); ?></option>
		<option value="newest" <?php selected( $sort_val, 'newest' ); ?>><?php echo esc_html( kojaqom_ui( 'explore', 'sort_newest', 'جدیدترین‌ها' ) ); ?></option>
	</select>

	<label class="kq-check-inline">
		<input type="checkbox" name="promoted" value="1" <?php checked( $promoted_val ); ?> />
		<span><?php echo esc_html( kojaqom_ui( 'explore', 'vip_only_label', 'فقط VIP' ) ); ?></span>
	</label>

	<label class="kq-check-inline">
		<input type="checkbox" name="open_now" value="1" <?php checked( $open_now_val ); ?> />
		<span><?php echo esc_html( kojaqom_ui( 'explore', 'open_now_label', 'فقط اکنون باز' ) ); ?></span>
	</label>

	<label class="kq-check-inline">
		<input type="checkbox" name="has_offer" value="1" <?php checked( $has_offer_val ); ?> />
		<span>دارای تخفیف فعال</span>
	</label>

	<label class="kq-check-inline">
		<input type="checkbox" name="verified" value="1" <?php checked( $verified_val ); ?> />
		<span>تاییدشده (تیک آبی)</span>
	</label>

	<button type="submit" class="kq-btn kq-btn-primary"><?php echo esc_html( kojaqom_ui( 'explore', 'filter_btn', 'اعمال فیلتر' ) ); ?></button>
	<?php
	$has_active_filters = ( '' !== $q_val || '' !== $cat_val || '' !== $hood_val || '' !== $type_val || '' !== $amenity_val || '' !== $price_val || $promoted_val || $open_now_val || $has_offer_val || $verified_val || 'featured' !== $sort_val );
	if ( $has_active_filters ) :
		?>
		<a class="kq-btn kq-btn-outline" href="<?php echo esc_url( get_post_type_archive_link( 'kojaqom_place' ) ?: home_url( '/places/' ) ); ?>"><?php echo esc_html( kojaqom_ui( 'explore', 'reset_btn', 'پاک‌سازی فیلترها' ) ); ?></a>
	<?php endif; ?>
</form>
