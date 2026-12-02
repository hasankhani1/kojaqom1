<?php
/**
 * Responsive RTL Header for KojaQom Theme (v1.2.0 — fully editable from System Management).
 *
 * @package KojaQom
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

$settings      = function_exists( 'kojaqom_get_site_settings' ) ? kojaqom_get_site_settings() : array();
$site_title    = $settings['site_title'] ?? get_bloginfo( 'name' );
$online_url      = function_exists( 'kojaqom_get_page_url' ) ? kojaqom_get_page_url( 'online_businesses', 'online-businesses' ) : home_url( '/online-businesses/' );
$map_url         = function_exists( 'kojaqom_get_page_url' ) ? kojaqom_get_page_url( 'map', 'qom-map' ) : home_url( '/qom-map/' );
$portal_url      = function_exists( 'kojaqom_get_page_url' ) ? kojaqom_get_page_url( 'business_portal', 'business-portal' ) : home_url( '/business-portal/' );
$offers_url      = function_exists( 'kojaqom_get_page_url' ) ? kojaqom_get_page_url( 'offers', 'special-offers' ) : home_url( '/special-offers/' );
$collections_url = get_post_type_archive_link( 'kojaqom_collection' ) ?: home_url( '/collections/' );
$bookmarks_url   = function_exists( 'kojaqom_get_page_url' ) ? kojaqom_get_page_url( 'bookmarks', 'bookmarks' ) : home_url( '/bookmarks/' );
$account_url     = function_exists( 'kojaqom_get_page_url' ) ? kojaqom_get_page_url( 'account', 'my-account' ) : home_url( '/my-account/' );

$show_online      = kojaqom_ui_flag( 'header', 'show_online_nav', true );
$show_collections = kojaqom_ui_flag( 'header', 'show_collections_nav', true );
$show_portal      = kojaqom_ui_flag( 'header', 'show_portal_btn', true );
$show_offers      = kojaqom_ui_flag( 'header', 'show_offers_nav', true );
$show_bookmarks   = kojaqom_ui_flag( 'header', 'show_bookmarks_nav', true );
$show_account     = kojaqom_ui_flag( 'header', 'show_account_nav', true );
?>
<!doctype html>
<html <?php language_attributes(); ?> dir="rtl">
<head>
	<meta charset="<?php bloginfo( 'charset' ); ?>" />
	<meta name="viewport" content="width=device-width, initial-scale=1.0" />
	<?php wp_head(); ?>
</head>
<body <?php body_class( 'kq-body' ); ?>>
<?php wp_body_open(); ?>

<header class="kq-header">
	<div class="kq-container kq-header-inner">
		<div class="kq-brand">
			<?php if ( has_custom_logo() ) : ?>
				<?php the_custom_logo(); ?>
			<?php else : ?>
				<a class="kq-brand" href="<?php echo esc_url( home_url( '/' ) ); ?>">
					<span class="kq-brand-mark"><?php echo esc_html( kojaqom_ui( 'header', 'brand_mark', 'قم' ) ); ?></span>
					<span>
						<strong class="kq-brand-title"><?php echo esc_html( (string) $site_title ); ?></strong>
						<small class="kq-brand-sub"><?php echo esc_html( kojaqom_ui( 'header', 'brand_subtitle', 'راهنمای هوشمند شهر قم' ) ); ?></small>
					</span>
				</a>
			<?php endif; ?>
		</div>

		<nav class="kq-nav" aria-label="منوی اصلی">
			<?php if ( has_nav_menu( 'primary' ) ) : ?>
				<?php
				wp_nav_menu(
					array(
						'theme_location' => 'primary',
						'container'      => false,
						'menu_class'     => 'kq-wp-menu',
						'depth'          => 1,
					)
				);
				?>
			<?php else : ?>
				<a href="<?php echo esc_url( get_post_type_archive_link( 'kojaqom_place' ) ?: home_url( '/places/' ) ); ?>"><?php echo esc_html( kojaqom_ui( 'header', 'nav_places', 'کاوش مکان‌ها' ) ); ?></a>
				<?php if ( $show_online ) : ?>
					<a href="<?php echo esc_url( $online_url ); ?>"><?php echo esc_html( kojaqom_ui( 'header', 'nav_online_businesses', 'آنلاین‌ها' ) ); ?></a>
				<?php endif; ?>
				<?php if ( $show_collections ) : ?>
					<a href="<?php echo esc_url( $collections_url ); ?>"><?php echo esc_html( kojaqom_ui( 'header', 'nav_collections', 'کالکشن‌ها' ) ); ?></a>
				<?php endif; ?>
				<a href="<?php echo esc_url( $map_url ); ?>"><?php echo esc_html( kojaqom_ui( 'header', 'nav_map', 'نقشه قم' ) ); ?></a>
				<?php if ( $show_offers ) : ?>
					<a href="<?php echo esc_url( $offers_url ); ?>"><?php echo esc_html( kojaqom_ui( 'header', 'nav_offers', 'پیشنهاد ویژه' ) ); ?></a>
				<?php endif; ?>
				<a href="<?php echo esc_url( get_post_type_archive_link( 'kojaqom_event' ) ?: home_url( '/events/' ) ); ?>"><?php echo esc_html( kojaqom_ui( 'header', 'nav_events', 'رویدادها' ) ); ?></a>
				<a href="<?php echo esc_url( get_post_type_archive_link( 'kojaqom_article' ) ?: home_url( '/guides/' ) ); ?>"><?php echo esc_html( kojaqom_ui( 'header', 'nav_articles', 'مجله شهری' ) ); ?></a>
			<?php endif; ?>
		</nav>

		<div class="kq-header-actions">
			<?php if ( $show_bookmarks ) : ?>
				<a class="kq-header-icon-link" href="<?php echo esc_url( $bookmarks_url ); ?>" title="<?php echo esc_attr( kojaqom_ui( 'header', 'nav_bookmarks', 'نشان‌شده‌ها' ) ); ?>" aria-label="<?php echo esc_attr( kojaqom_ui( 'header', 'nav_bookmarks', 'نشان‌شده‌ها' ) ); ?>">
					<span aria-hidden="true">♡</span>
					<span class="kq-bm-badge" data-kq-bm-count hidden>0</span>
				</a>
			<?php endif; ?>
			<?php if ( $show_account ) : ?>
				<a class="kq-btn kq-btn-outline kq-header-acct-link" href="<?php echo esc_url( $account_url ); ?>"><?php echo esc_html( is_user_logged_in() ? kojaqom_ui( 'header', 'nav_account', 'حساب کاربری' ) : 'ورود / ثبت‌نام' ); ?></a>
			<?php endif; ?>
			<?php if ( $show_portal ) : ?>
				<a class="kq-btn kq-btn-primary" href="<?php echo esc_url( $portal_url ); ?>"><?php echo esc_html( kojaqom_ui( 'header', 'btn_portal', 'پنل کسب‌وکار' ) ); ?></a>
			<?php endif; ?>
			<button type="button" class="kq-mobile-toggle" id="kq-mobile-menu-btn" aria-label="باز کردن منو">☰</button>
		</div>
	</div>

	<div class="kq-mobile-drawer" id="kq-mobile-drawer" hidden>
		<?php if ( has_nav_menu( 'primary' ) ) : ?>
			<?php
			wp_nav_menu(
				array(
					'theme_location' => 'primary',
					'container'      => false,
					'menu_class'     => 'kq-mobile-wp-menu',
					'depth'          => 1,
				)
			);
			?>
		<?php else : ?>
			<a href="<?php echo esc_url( home_url( '/' ) ); ?>"><?php echo esc_html( kojaqom_ui( 'header', 'nav_home', 'صفحه نخست' ) ); ?></a>
			<a href="<?php echo esc_url( get_post_type_archive_link( 'kojaqom_place' ) ?: home_url( '/places/' ) ); ?>"><?php echo esc_html( kojaqom_ui( 'header', 'nav_places', 'کاوش مکان‌ها' ) ); ?></a>
			<?php if ( $show_online ) : ?>
				<a href="<?php echo esc_url( $online_url ); ?>"><?php echo esc_html( kojaqom_ui( 'header', 'nav_online_businesses', 'کسب‌وکارهای آنلاین' ) ); ?></a>
			<?php endif; ?>
			<?php if ( $show_collections ) : ?>
				<a href="<?php echo esc_url( $collections_url ); ?>"><?php echo esc_html( kojaqom_ui( 'header', 'nav_collections', 'کالکشن‌های قم' ) ); ?></a>
			<?php endif; ?>
			<a href="<?php echo esc_url( $map_url ); ?>"><?php echo esc_html( kojaqom_ui( 'header', 'nav_map', 'نقشه قم' ) ); ?></a>
			<a href="<?php echo esc_url( get_post_type_archive_link( 'kojaqom_event' ) ?: home_url( '/events/' ) ); ?>"><?php echo esc_html( kojaqom_ui( 'header', 'nav_events', 'رویدادها' ) ); ?></a>
			<a href="<?php echo esc_url( get_post_type_archive_link( 'kojaqom_article' ) ?: home_url( '/guides/' ) ); ?>"><?php echo esc_html( kojaqom_ui( 'header', 'nav_articles', 'مجله شهری' ) ); ?></a>
			<?php if ( $show_offers ) : ?>
				<a href="<?php echo esc_url( $offers_url ); ?>"><?php echo esc_html( kojaqom_ui( 'header', 'nav_offers', 'پیشنهاد ویژه' ) ); ?></a>
			<?php endif; ?>
			<?php if ( $show_bookmarks ) : ?>
				<a href="<?php echo esc_url( $bookmarks_url ); ?>"><?php echo esc_html( kojaqom_ui( 'header', 'nav_bookmarks', 'نشان‌شده‌ها' ) ); ?></a>
			<?php endif; ?>
			<?php if ( $show_account ) : ?>
				<a href="<?php echo esc_url( $account_url ); ?>"><?php echo esc_html( kojaqom_ui( 'header', 'nav_account', 'حساب کاربری' ) ); ?></a>
			<?php endif; ?>
		<?php endif; ?>
		<?php if ( $show_portal ) : ?>
			<a href="<?php echo esc_url( $portal_url ); ?>"><?php echo esc_html( kojaqom_ui( 'header', 'btn_portal', 'پنل کسب‌وکار' ) ); ?></a>
		<?php endif; ?>
	</div>
</header>

<main class="kq-main">
