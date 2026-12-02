<?php
/**
 * Footer template for KojaQom Theme (v2.8.0 — fully editable from System Management).
 *
 * @package KojaQom
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

$settings    = function_exists( 'kojaqom_get_site_settings' ) ? kojaqom_get_site_settings() : array();
$portal_url  = function_exists( 'kojaqom_get_page_url' ) ? kojaqom_get_page_url( 'business_portal', 'business-portal' ) : home_url( '/business-portal/' );
$submit_url  = function_exists( 'kojaqom_get_page_url' ) ? kojaqom_get_page_url( 'submit_place', 'submit-place' ) : home_url( '/submit-place/' );
$online_url      = function_exists( 'kojaqom_get_page_url' ) ? kojaqom_get_page_url( 'online_businesses', 'online-businesses' ) : home_url( '/online-businesses/' );
$collections_url = get_post_type_archive_link( 'kojaqom_collection' ) ?: home_url( '/collections/' );
$ads_url         = function_exists( 'kojaqom_get_page_url' ) ? kojaqom_get_page_url( 'advertising', 'advertising' ) : home_url( '/advertising/' );
$brands_url  = function_exists( 'kojaqom_get_page_url' ) ? kojaqom_get_page_url( 'brands', 'brands' ) : home_url( '/brands/' );
$offers_url  = function_exists( 'kojaqom_get_page_url' ) ? kojaqom_get_page_url( 'offers', 'special-offers' ) : home_url( '/special-offers/' );
$tickets_url = function_exists( 'kojaqom_get_page_url' ) ? kojaqom_get_page_url( 'user_tickets', 'support-tickets' ) : home_url( '/support-tickets/' );
$contact_url = function_exists( 'kojaqom_get_page_url' ) ? kojaqom_get_page_url( 'contact', 'contact-us' ) : home_url( '/contact-us/' );
$about_url   = function_exists( 'kojaqom_get_page_url' ) ? kojaqom_get_page_url( 'about', 'about-kojaqom' ) : home_url( '/about-kojaqom/' );
$guide_url   = function_exists( 'kojaqom_get_page_url' ) ? kojaqom_get_page_url( 'guide', 'user-guide' ) : home_url( '/user-guide/' );
$terms_url   = function_exists( 'kojaqom_get_page_url' ) ? kojaqom_get_page_url( 'terms', 'terms-privacy' ) : home_url( '/terms-privacy/' );
$cats        = get_terms( array( 'taxonomy' => 'place_category', 'parent' => 0, 'hide_empty' => false, 'number' => 6 ) );
$office_addr = kojaqom_ui( 'footer', 'office_address', '' );
$work_hours  = kojaqom_ui( 'footer', 'working_hours', '' );
?>
</main>

<footer class="kq-footer">
	<div class="kq-container kq-footer-grid">
		<div>
			<strong class="kq-footer-brand"><?php echo esc_html( (string) ( $settings['site_title'] ?? 'کجاقم' ) ); ?></strong>
			<p class="kq-footer-desc"><?php echo esc_html( (string) ( $settings['site_description'] ?? '' ) ); ?></p>
			<?php if ( '' !== $office_addr ) : ?>
				<p class="kq-footer-desc" style="margin-top:0.5rem;"><?php echo esc_html( $office_addr ); ?></p>
			<?php endif; ?>
			<?php if ( '' !== $work_hours ) : ?>
				<p class="kq-footer-desc" style="margin-top:0.25rem;opacity:0.85;"><?php echo esc_html( $work_hours ); ?></p>
			<?php endif; ?>
		</div>

		<div>
			<h4><?php echo esc_html( kojaqom_ui( 'footer', 'col1_title', 'دسته‌بندی‌های شهر قم' ) ); ?></h4>
			<ul>
				<?php if ( is_array( $cats ) ) : ?>
					<?php foreach ( $cats as $c ) : ?>
						<li><a href="<?php echo esc_url( get_term_link( $c ) ); ?>"><?php echo esc_html( $c->name ); ?></a></li>
					<?php endforeach; ?>
				<?php endif; ?>
			</ul>
		</div>

		<div>
			<h4><?php echo esc_html( kojaqom_ui( 'footer', 'col2_title', 'اصناف و راهنمای سایت' ) ); ?></h4>
			<?php if ( has_nav_menu( 'footer' ) ) : ?>
				<?php
				wp_nav_menu(
					array(
						'theme_location' => 'footer',
						'container'      => false,
						'depth'          => 1,
					)
				);
				?>
			<?php else : ?>
				<ul>
					<li><a href="<?php echo esc_url( $submit_url ); ?>"><?php echo esc_html( kojaqom_ui( 'footer', 'link_submit', 'ثبت رایگان کسب‌وکار' ) ); ?></a></li>
					<li><a href="<?php echo esc_url( $online_url ); ?>"><?php echo esc_html( kojaqom_ui( 'footer', 'link_online_businesses', 'کسب‌وکارهای آنلاین قم' ) ); ?></a></li>
					<li><a href="<?php echo esc_url( $collections_url ); ?>"><?php echo esc_html( kojaqom_ui( 'footer', 'link_collections', 'کالکشن‌ها و راهنماهای قم' ) ); ?></a></li>
					<li><a href="<?php echo esc_url( $offers_url ); ?>"><?php echo esc_html( kojaqom_ui( 'footer', 'link_offers', 'تخفیف‌ها و پیشنهادهای ویژه' ) ); ?></a></li>
					<li><a href="<?php echo esc_url( $portal_url ); ?>"><?php echo esc_html( kojaqom_ui( 'footer', 'link_portal', 'ورود به پنل صاحبان کسب‌وکار' ) ); ?></a></li>
					<li><a href="<?php echo esc_url( $ads_url ); ?>"><?php echo esc_html( kojaqom_ui( 'footer', 'link_ads', 'تعرفه‌ها و تبلیغات VIP' ) ); ?></a></li>
					<li><a href="<?php echo esc_url( $brands_url ); ?>"><?php echo esc_html( kojaqom_ui( 'footer', 'link_brands', 'برندها و شعب معتبر قم' ) ); ?></a></li>
					<li><a href="<?php echo esc_url( $tickets_url ); ?>"><?php echo esc_html( kojaqom_ui( 'footer', 'link_tickets', 'تیکت پشتیبانی و گزارش تخلف' ) ); ?></a></li>
					<li><a href="<?php echo esc_url( $guide_url ); ?>"><?php echo esc_html( kojaqom_ui( 'footer', 'link_guide', 'راهنمای استفاده' ) ); ?></a></li>
					<li>
						<a href="<?php echo esc_url( $about_url ); ?>"><?php echo esc_html( kojaqom_ui( 'footer', 'link_about', 'درباره کجاقم' ) ); ?></a>
						•
						<a href="<?php echo esc_url( $terms_url ); ?>"><?php echo esc_html( kojaqom_ui( 'footer', 'link_terms', 'قوانین' ) ); ?></a>
					</li>
				</ul>
			<?php endif; ?>
		</div>

		<div>
			<h4><?php echo esc_html( kojaqom_ui( 'footer', 'col3_title', 'تماس و شبکه‌های اجتماعی' ) ); ?></h4>
			<p dir="ltr" style="text-align:right;"><?php echo esc_html( (string) ( $settings['contact_phone'] ?? '025-32900100' ) ); ?></p>
			<p dir="ltr" style="text-align:right;"><?php echo esc_html( (string) ( $settings['contact_email'] ?? 'info@kojaqom.ir' ) ); ?></p>
			<p><a href="<?php echo esc_url( $contact_url ); ?>" style="color:#5eead4;font-weight:700;"><?php echo esc_html( kojaqom_ui( 'footer', 'link_contact', 'فرم تماس با ما ←' ) ); ?></a></p>
			<div class="kq-socials">
				<?php if ( ! empty( $settings['instagram'] ) ) : ?>
					<a href="<?php echo esc_url( 'https://instagram.com/' . ltrim( (string) $settings['instagram'], '@' ) ); ?>" target="_blank" rel="noopener noreferrer"><?php echo esc_html( kojaqom_ui( 'footer', 'social_instagram_label', 'اینستاگرام' ) ); ?></a>
				<?php endif; ?>
				<?php if ( ! empty( $settings['telegram'] ) ) : ?>
					<a href="<?php echo esc_url( 'https://t.me/' . ltrim( (string) $settings['telegram'], '@' ) ); ?>" target="_blank" rel="noopener noreferrer"><?php echo esc_html( kojaqom_ui( 'footer', 'social_telegram_label', 'تلگرام' ) ); ?></a>
				<?php endif; ?>
				<?php if ( ! empty( $settings['eitaa'] ) ) : ?>
					<a href="<?php echo esc_url( 'https://eitaa.com/' . ltrim( (string) $settings['eitaa'], '@' ) ); ?>" target="_blank" rel="noopener noreferrer"><?php echo esc_html( kojaqom_ui( 'footer', 'social_eitaa_label', 'ایتا' ) ); ?></a>
				<?php endif; ?>
				<?php if ( ! empty( $settings['bale'] ) ) : ?>
					<a href="<?php echo esc_url( 'https://ble.ir/' . ltrim( (string) $settings['bale'], '@' ) ); ?>" target="_blank" rel="noopener noreferrer"><?php echo esc_html( kojaqom_ui( 'footer', 'social_bale_label', 'بله' ) ); ?></a>
				<?php endif; ?>
			</div>
		</div>
	</div>

	<div class="kq-footer-bottom">
		<div class="kq-container">
			<p><?php echo esc_html( (string) ( $settings['copyright_text'] ?? 'تمامی حقوق برای کجاقم محفوظ است.' ) ); ?></p>
		</div>
	</div>
</footer>

<?php wp_footer(); ?>
</body>
</html>
