<?php
/**
 * One-click idempotent Qom demo data seeder for rapid deployment.
 * Seeds categories, neighborhoods, owners, places, events, articles,
 * plus sample CRM leads, branches, tickets, tasks, communications, and campaigns.
 *
 * @package KojaQomCore
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Seed full Qom demo ecosystem.
 *
 * @return array<string, int> Summary of created items.
 */
function kojaqom_seed_demo_data(): array {
	global $wpdb;
	$t = kojaqom_get_tables();

	$summary = array(
		'categories'    => 0,
		'neighborhoods' => 0,
		'owners'        => 0,
		'places'        => 0,
		'events'        => 0,
		'articles'      => 0,
		'crm_records'   => 0,
	);

	// 1. Categories + Subcategories.
	$categories = array(
		'tourism-culture'   => array(
			'name' => 'جاذبه‌های تاریخی و فرهنگی',
			'desc' => 'ابنیه تاریخی، مساجد، عمارت‌های کهن و شاهکارهای معماری اصیل شهر قم',
			'subs' => array(
				'shrines-mosques' => 'زیارتگاه‌ها و مساجد کهن',
				'historic-houses' => 'خانه‌های تاریخی',
				'bazaars'         => 'تیمچه‌ها و راسته‌های قدیمی',
				'museums'         => 'موزه‌ها و گنجینه‌ها',
			),
		),
		'food-cafe'         => array(
			'name' => 'کافه و رستوران‌ها',
			'desc' => 'رستوران‌های سنتی، کافه‌های دنج، فودکورت‌های مدرن و فست‌فودهای معروف قم',
			'subs' => array(
				'traditional-dining' => 'رستوران‌های اصیل و سنتی',
				'modern-cafes'       => 'کافه‌های دنج و اسپشیالتی',
				'fastfood'           => 'فست‌فود و برگر',
			),
		),
		'shopping'          => array(
			'name' => 'مراکز خرید و بازارها',
			'desc' => 'پاساژهای لوکس، مجتمع‌های تجاری جدید و بازارهای سنتی قم',
			'subs' => array(
				'malls'               => 'مجتمع‌های تجاری مدرن',
				'traditional-markets' => 'بازار سنتی و کهنه',
			),
		),
		'souvenirs'         => array(
			'name' => 'سوهان و سوغات اصیل',
			'desc' => 'معروف‌ترین کارگاه‌ها و فروشگاه‌های سوهان، گز و صنایع دستی ماندگار قم',
			'subs' => array(
				'authentic-sohan' => 'سوهان‌پزی‌های باسابقه',
				'handicrafts'     => 'صنایع دستی و سفال',
			),
		),
		'nature-recreation' => array(
			'name' => 'تفریحات، بوستان و طبیعت',
			'desc' => 'کویرهای سحرانگیز، دریاچه نمک، پارک‌های کوهستانی و شهربازی‌های شهر',
			'subs' => array(
				'parks'        => 'بوستان‌ها و تفرجگاه‌های شهری',
				'desert-trips' => 'کویرگردی و پدیده‌های طبیعی',
			),
		),
		'services'          => array(
			'name' => 'خدمات شهری و تخصصی',
			'desc' => 'مراکز درمانی برتر، اقامتگاه‌ها، هتل‌ها و خدمات ضروری برای شهروندان و زائران',
			'subs' => array(
				'hotels'  => 'هتل‌ها و اقامتگاه‌ها',
				'medical' => 'مراکز درمانی و تخصصی',
			),
		),
	);

	foreach ( $categories as $slug => $cat ) {
		$parent = term_exists( $slug, 'place_category' );
		if ( ! $parent ) {
			$parent = wp_insert_term( $cat['name'], 'place_category', array( 'slug' => $slug, 'description' => $cat['desc'] ) );
			if ( ! is_wp_error( $parent ) ) {
				++$summary['categories'];
			}
		}
		$parent_id = is_array( $parent ) ? (int) $parent['term_id'] : 0;
		if ( $parent_id > 0 ) {
			foreach ( $cat['subs'] as $sub_slug => $sub_name ) {
				if ( ! term_exists( $sub_slug, 'place_category' ) ) {
					wp_insert_term( $sub_name, 'place_category', array( 'slug' => $sub_slug, 'parent' => $parent_id ) );
				}
			}
		}
	}

	// 2. Qom Neighborhoods.
	$neighborhoods = array(
		'haram-center' => array( 'حرم مطهر و بافت کهن', 'قلب تاریخی و معنوی شهر قم شامل راسته بازار کهنه، تیمچه‌های قاجاری و خانه‌های تاریخی.' ),
		'salariyeh'    => array( 'سالاریه', 'محله‌ای سرسبز و مدرن در جنوب غربی قم؛ پاتوق کافه‌های تخصصی و مجتمع‌های تجاری.' ),
		'zanbilabad'   => array( 'زنبیل‌آباد (شهید صدوقی)', 'یکی از پرترددترین بلوارهای تجاری و تفریحی قم با دسترسی مستقیم به بوستان علوی.' ),
		'amin-blvd'    => array( 'بلوار امین', 'محور اصلی کلینیک‌های تخصصی پزشکی، مراکز سوهان‌پزی معتبر و کافه‌های دانشجویی.' ),
		'safaeiyeh'    => array( 'صفاییه (شهدا)', 'مرکز فرهنگی، کتاب‌فروشی‌های مرجع و چاپخانه‌های قم در همسایگی بافت قدیمی.' ),
		'dorshahr'     => array( 'دورشهر (شهید فاطمی)', 'محله‌ای آرام و اصیل با رستوران‌های باسابقه خانوادگی و دسترسی آسان به مرکز شهر.' ),
		'bajak'        => array( 'باجک (۱۹ دی)', 'از محله‌های ریشه‌دار قم با دسترسی به آثار تاریخی گنبدهای سبز و مراکز صنایع دستی.' ),
		'pardisan'     => array( 'پردیسان', 'شهرک جدید و دانشگاهی در جنوب قم با مجتمع‌های بزرگ و بوستان‌های خانوادگی.' ),
	);

	foreach ( $neighborhoods as $slug => $data ) {
		if ( ! term_exists( $slug, 'place_neighborhood' ) ) {
			$res = wp_insert_term( $data[0], 'place_neighborhood', array( 'slug' => $slug, 'description' => $data[1] ) );
			if ( ! is_wp_error( $res ) ) {
				++$summary['neighborhoods'];
			}
		}
	}

	// 3. Business Owners.
	$owner_map   = array();
	$seed_owners = array(
		'arg'      => array( 'امیرمسعود عسگری', '09121518800', 'info@arg-salariyeh.ir', 'گروه پذیرایی ارگ قم', 'vip' ),
		'sohan'    => array( 'حاج حسین مقصودی', '09123515050', 'sales@hajhossein-sohan.ir', 'مجموعه سوهان حاج حسین و پسران', 'featured' ),
		'asrjadid' => array( 'شرکت توسعه تجارت عصر جدید', '09122510100', 'crm@asrejadid.ir', 'مجتمع تجاری عصر جدید', 'vip' ),
		'khadem'   => array( 'محمدجواد خادم', '09121532000', '', 'رستوران‌های سنتی خادم', 'free' ),
		'khorshid' => array( 'مهدی ابراهیمی', '09127514400', '', 'مجموعه اقامتی خورشید حرم', 'featured' ),
	);

	foreach ( $seed_owners as $key => $o ) {
		$existing_id = $wpdb->get_var( $wpdb->prepare( "SELECT id FROM {$t['owners']} WHERE phone = %s LIMIT 1", $o[1] ) );
		if ( $existing_id ) {
			$owner_map[ $key ] = (int) $existing_id;
		} else {
			$wpdb->insert(
				$t['owners'],
				array(
					'name'           => $o[0],
					'phone'          => $o[1],
					'email'          => $o[2],
					'brand_name'     => $o[3],
					'verified'       => 1,
					'plan_type'      => $o[4],
					'portal_enabled' => 1,
					'created_at'     => current_time( 'mysql' ),
					'updated_at'     => current_time( 'mysql' ),
				),
				array( '%s', '%s', '%s', '%s', '%d', '%s', '%d', '%s', '%s' )
			);
			$owner_map[ $key ] = (int) $wpdb->insert_id;
			++$summary['owners'];
		}
	}

	// 4. Qom Places.
	$default_hours = wp_json_encode(
		array(
			'saturday'  => array( 'open' => '09:00', 'close' => '22:00' ),
			'sunday'    => array( 'open' => '09:00', 'close' => '22:00' ),
			'monday'    => array( 'open' => '09:00', 'close' => '22:00' ),
			'tuesday'   => array( 'open' => '09:00', 'close' => '22:00' ),
			'wednesday' => array( 'open' => '09:00', 'close' => '22:00' ),
			'thursday'  => array( 'open' => '09:00', 'close' => '23:00' ),
			'friday'    => array( 'open' => '10:00', 'close' => '22:00' ),
		)
	);

	$places = array(
		array(
			'slug'       => 'timcheh-bozorg-qom',
			'title'      => 'تیمچه بزرگ بازار تاریخی قم',
			'excerpt'    => 'شاهکار معماری دوره قاجار با مرتفع‌ترین سقف مقرنس ضربی ایران اثر استاد حسن قمی',
			'content'    => 'تیمچه بزرگ بازار قم یکی از باشکوه‌ترین نمونه‌های معماری مسقف سنتی در ایران است.',
			'type'       => 'landmark',
			'cat'        => 'tourism-culture',
			'hood'       => 'haram-center',
			'owner'      => '',
			'address'    => 'قم، خیابان طالقانی (آذر)، راسته بازار کهنه، ورودی تیمچه فرش',
			'phone'      => '02537704512',
			'lat'        => 34.6421,
			'lng'        => 50.8845,
			'rating'     => 4.9,
			'price'      => 'economic',
			'featured'   => 1,
			'promoted'   => 1,
			'image_file' => 'place_timcheh_bazaar_1794248980212.jpg',
			'amenities'  => array( 'امکان عکاسی معماری', 'دسترسی پیاده از حرم', 'خرید فرش دستباف ابریشم' ),
		),
		array(
			'slug'       => 'arg-salariyeh-cafe-restaurant',
			'title'      => 'کافه رستوران عمارت ارگ سالاریه',
			'excerpt'    => 'فضایی آرام با معماری تلفیقی، منوی نوشیدنی‌های تخصصی و غذاهای اصیل ایرانی و فرنگی',
			'content'    => 'کافه رستوران ارگ سالاریه قم با طراحی چشم‌نواز یکی از محبوب‌ترین پاتوق‌های اهالی قم است.',
			'type'       => 'business',
			'cat'        => 'food-cafe',
			'hood'       => 'salariyeh',
			'owner'      => 'arg',
			'address'    => 'قم، سالاریه، نبش فلکه میثم، خیابان اقاقیا، پلاک ۱۸',
			'phone'      => '02532918800',
			'lat'        => 34.6148,
			'lng'        => 50.8495,
			'rating'     => 4.7,
			'price'      => 'upscale',
			'featured'   => 1,
			'promoted'   => 1,
			'image_file' => 'place_cafe_restaurant_1794248981879.jpg',
			'amenities'  => array( 'اینترنت وای‌فای رایگان', 'فضای باز و دلنشین', 'جای پارک اختصاصی' ),
		),
		array(
			'slug'       => 'asr-e-jadid-shopping-center',
			'title'      => 'مرکز خرید و تفریحی عصر جدید',
			'excerpt'    => 'بزرگترین مجتمع تجاری مدرن سالاریه با برندهای برتر پوشاک، فودکورت و شهربازی کودکان',
			'content'    => 'مجتمع تجاری عصر جدید در قلب منطقه سالاریه قم در ۱۱ طبقه شامل فروشگاه‌ها، هایپرمارکت و فودکورت قرار دارد.',
			'type'       => 'business',
			'cat'        => 'shopping',
			'hood'       => 'salariyeh',
			'owner'      => 'asrjadid',
			'address'    => 'قم، سالاریه، میدان میثم، ابتدای بلوار گلستان',
			'phone'      => '02532400100',
			'lat'        => 34.6160,
			'lng'        => 50.8480,
			'rating'     => 4.6,
			'price'      => 'moderate',
			'featured'   => 1,
			'promoted'   => 1,
			'image_file' => 'place_shopping_mall_1794248982201.jpg',
			'amenities'  => array( 'پارکینگ طبقاتی', 'شهربازی کودکان', 'فودکورت متنوع' ),
		),
		array(
			'slug'       => 'sohan-haj-hossein-qom',
			'title'      => 'سوهان اصیل حاج حسین و پسران (شعبه بلوار امین)',
			'excerpt'    => 'تولیدکننده سنتی سوهان لقمه‌ای و گل کره‌ای با روغن حیوانی خالص و خلال پسته اعلا',
			'content'    => 'سوهان حاج حسین از قدیمی‌ترین نام‌های تولید سوهان سنتی در شهر قم است.',
			'type'       => 'business',
			'cat'        => 'souvenirs',
			'hood'       => 'amin-blvd',
			'owner'      => 'sohan',
			'address'    => 'قم، بلوار امین، بین کوچه ۱۱ و ۱۳، فروشگاه مرکزی سوهان حاج حسین',
			'phone'      => '02532935050',
			'lat'        => 34.6275,
			'lng'        => 50.8631,
			'rating'     => 4.9,
			'price'      => 'moderate',
			'featured'   => 1,
			'promoted'   => 1,
			'image_file' => 'place_timcheh_bazaar_1794248980212.jpg',
			'amenities'  => array( 'امکان تست رایگان', 'بسته‌بندی کادویی مقاوم', 'ارسال پستی به سراسر کشور' ),
		),
		array(
			'slug'       => 'qom-salt-lake-howz-e-soltan',
			'title'      => 'دریاچه نمک و کویر حوض سلطان',
			'excerpt'    => 'آینه طبیعی کویر با بلورهای چندضلعی نمک و مناظر تماشایی غروب خورشید',
			'content'    => 'دریاچه نمک حوض سلطان واقع در کیلومتر ۴۰ اتوبان قم - تهران بزرگترین آینه طبیعی ایران است.',
			'type'       => 'landmark',
			'cat'        => 'nature-recreation',
			'hood'       => 'haram-center',
			'owner'      => '',
			'address'    => 'قم، ۴۰ کیلومتری شمال شهر قم، ورودی جاده اختصاصی حوض سلطان',
			'phone'      => '',
			'lat'        => 34.6750,
			'lng'        => 50.9050,
			'rating'     => 4.8,
			'price'      => 'economic',
			'featured'   => 1,
			'promoted'   => 0,
			'image_file' => 'place_desert_attraction_1794248981691.jpg',
			'amenities'  => array( 'عکاسی نجومی و پانوراما', 'دسترسی با خودروی سواری' ),
		),
		array(
			'slug'       => 'hotel-khorshid-haram-qom',
			'title'      => 'هتل چهار ستاره خورشید حرم',
			'excerpt'    => 'اقامتگاه استاندارد در ۵۰۰ متری صحن مطهر با رستوران چشم‌انداز و پارکینگ سرپوشیده',
			'content'    => 'هتل خورشید با ۱۱۰ اتاق و سوئیت مجهز در نزدیکی حرم مطهر قرار دارد.',
			'type'       => 'service',
			'cat'        => 'services',
			'hood'       => 'haram-center',
			'owner'      => 'khorshid',
			'address'    => 'قم، بلوار پیامبر اعظم، میدان مطهری، جنب خیابان ارم',
			'phone'      => '02537744400',
			'lat'        => 34.6432,
			'lng'        => 50.8761,
			'rating'     => 4.6,
			'price'      => 'upscale',
			'featured'   => 0,
			'promoted'   => 1,
			'image_file' => 'hero_qom_skyline_1794248980296.jpg',
			'amenities'  => array( 'پذیرش ۲۴ ساعته', 'پارکینگ اختصاصی', 'نزدیک به حرم' ),
		),
		array(
			'slug'       => 'khadem-traditional-restaurant',
			'title'      => 'رستوران سنتی خادم قم',
			'excerpt'    => 'میزبانی اصیل قمی با چلوکباب‌های برگ ممتاز، دیزی سفالی مخصوص و ته‌چین زعفرانی',
			'content'    => 'رستوران سنتی خادم با سابقه بیش از سه دهه خدمت‌رسانی به زائران و مجاوران شهر قم.',
			'type'       => 'business',
			'cat'        => 'food-cafe',
			'hood'       => 'dorshahr',
			'owner'      => 'khadem',
			'address'    => 'قم، خیابان دورشهر (شهید فاطمی)، روبروی کوچه ۱۶',
			'phone'      => '02537732000',
			'lat'        => 34.6320,
			'lng'        => 50.8705,
			'rating'     => 4.8,
			'price'      => 'moderate',
			'featured'   => 0,
			'promoted'   => 0,
			'image_file' => 'place_cafe_restaurant_1794248981879.jpg',
			'amenities'  => array( 'تخت‌های چوبی سنتی', 'ارسال سریع' ),
		),
		array(
			'slug'       => 'gozar-khan-qom',
			'title'      => 'سرای تاریخی و شربت‌خانه گذر خان',
			'excerpt'    => 'حیاط قاجاری بازسازی‌شده در قلب بافت کهن با غرفه‌های صنایع دستی و شربت‌سرای سنتی',
			'content'    => 'سرای گذر خان در نزدیکی حرم مطهر میزبان هنرمندان خرمهره‌ساز، قالیبافان و گردشگران است.',
			'type'       => 'landmark',
			'cat'        => 'tourism-culture',
			'hood'       => 'haram-center',
			'owner'      => 'arg',
			'address'    => 'قم، خیابان آذر، کوچه گذر خان، جنب مسجد جامع',
			'phone'      => '02537719920',
			'lat'        => 34.6404,
			'lng'        => 50.8822,
			'rating'     => 4.8,
			'price'      => 'economic',
			'featured'   => 1,
			'promoted'   => 0,
			'image_file' => 'event_cultural_festival_1795948309558.jpg',
			'amenities'  => array( 'حیاط تاریخی قاجاری', 'شربت‌خانه و دمنوش', 'غرفه خرمهره فیروزه‌ای' ),
		),
		array(
			'slug'           => 'qom-sohan-online-shop',
			'title'          => 'فروشگاه آنلاین سوهان و گز سنتی قم',
			'excerpt'        => 'ارسال مستقیم سوهان تازه، حلوا سوهانی و سوغات اصیل قم به صورت آنلاین با پیک درون‌شهری و پست سراسری',
			'content'        => 'کسب‌وکار آنلاین تولید و عرضه مستقیم سوهان ممتاز قم با بسته‌بندی هدیه و ارسال سریع به سراسر شهر قم و ایران.',
			'type'           => 'online_business',
			'delivery_scope' => 'qom_and_iran',
			'website'        => 'https://sohan-online.example.ir',
			'instagram'      => 'qom_sohan_online',
			'eitaa'          => 'qom_sohan_online',
			'cat'            => 'shopping-souvenirs',
			'hood'           => '',
			'owner'          => 'saedinia',
			'address'        => 'ارسال آنلاین از شهر قم به سراسر قم و ایران',
			'phone'          => '09120001405',
			'lat'            => 34.6416,
			'lng'            => 50.8789,
			'rating'         => 4.9,
			'price'          => 'moderate',
			'featured'       => 1,
			'promoted'       => 0,
			'image_file'     => 'place_shopping_bazaar_1794248981140.jpg',
			'amenities'      => array( 'ارسال سریع' ),
		),
	);

	$place_map = array();
	foreach ( $places as $pl ) {
		$existing = get_page_by_path( $pl['slug'], OBJECT, 'kojaqom_place' );
		if ( $existing ) {
			$place_map[ $pl['slug'] ] = (int) $existing->ID;
			continue;
		}
		$pid = wp_insert_post(
			array(
				'post_type'    => 'kojaqom_place',
				'post_status'  => 'publish',
				'post_name'    => $pl['slug'],
				'post_title'   => $pl['title'],
				'post_excerpt' => $pl['excerpt'],
				'post_content' => $pl['content'],
			)
		);
		if ( is_wp_error( $pid ) || ! $pid ) {
			continue;
		}

		wp_set_object_terms( $pid, array( $pl['cat'] ), 'place_category' );
		if ( ! empty( $pl['hood'] ) ) {
			wp_set_object_terms( $pid, array( $pl['hood'] ), 'place_neighborhood' );
		}
		wp_set_object_terms( $pid, $pl['amenities'], 'place_amenity' );

		update_post_meta( $pid, '_kojaqom_place_type', $pl['type'] );
		if ( ! empty( $pl['delivery_scope'] ) ) {
			update_post_meta( $pid, '_kojaqom_delivery_scope', $pl['delivery_scope'] );
		}
		if ( ! empty( $pl['website'] ) ) {
			update_post_meta( $pid, '_kojaqom_website', $pl['website'] );
		}
		if ( ! empty( $pl['instagram'] ) ) {
			update_post_meta( $pid, '_kojaqom_instagram', $pl['instagram'] );
		}
		if ( ! empty( $pl['eitaa'] ) ) {
			update_post_meta( $pid, '_kojaqom_eitaa', $pl['eitaa'] );
		}
		update_post_meta( $pid, '_kojaqom_owner_id', $pl['owner'] && isset( $owner_map[ $pl['owner'] ] ) ? $owner_map[ $pl['owner'] ] : 0 );
		update_post_meta( $pid, '_kojaqom_address', $pl['address'] );
		update_post_meta( $pid, '_kojaqom_phone', $pl['phone'] );
		update_post_meta( $pid, '_kojaqom_lat', $pl['lat'] );
		update_post_meta( $pid, '_kojaqom_lng', $pl['lng'] );
		update_post_meta( $pid, '_kojaqom_rating', $pl['rating'] );
		update_post_meta( $pid, '_kojaqom_price_level', $pl['price'] );
		update_post_meta( $pid, '_kojaqom_is_featured', $pl['featured'] ? '1' : '0' );
		update_post_meta( $pid, '_kojaqom_is_promoted', $pl['promoted'] ? '1' : '0' );
		update_post_meta( $pid, '_kojaqom_working_hours', $default_hours );
		update_post_meta( $pid, '_kojaqom_theme_image', $pl['image_file'] );

		kojaqom_sync_place_geo_row( (int) $pid );
		$place_map[ $pl['slug'] ] = (int) $pid;
		++$summary['places'];
	}

	// 5. Qom Events.
	$events = array(
		array(
			'slug'       => 'qom-handicraft-silk-festival',
			'title'      => 'جشنواره پاییزه صنایع دستی، فرش ابریشم و سوغات قم',
			'excerpt'    => 'نمایشگاه زنده قالیبافی ابریشم، سفالگری خرمهره، قلم‌زنی و پخت سنتی سوهان در حیاط تاریخی گذر خان',
			'content'    => 'این رویداد فرهنگی با حضور ۵۰ استادکار برجسته استان قم در حیاط تاریخی گذر خان برگزار می‌شود.',
			'date_label' => '۱۵ تا ۲۲ آذر ۱۴۰۵',
			'time_label' => '۱۶:۰۰ تا ۲۲:۳۰',
			'location'   => 'سرای تاریخی گذر خان و تیمچه بزرگ',
			'organizer'  => 'انجمن میراث فرهنگی و گروه ارگ قم',
			'price'      => 'ورود آزاد و رایگان',
			'image_file' => 'event_cultural_festival_1795948309558.jpg',
		),
		array(
			'slug'       => 'qom-salt-lake-astronomy-camp',
			'title'      => 'شب رصد ستارگان و کهکشان راه‌شیری در کویر و حوض سلطان',
			'excerpt'    => 'تور تخصصی نجوم آماتوری، رصد با تلسکوپ‌های پیشرفته و شب‌نشینی در حاشیه دریاچه نمک قم',
			'content'    => 'با راهنمایی کارشناسان انجمن نجوم قم شبی به‌یادماندنی را در آسمان تاریک حاشیه حوض سلطان تجربه کنید.',
			'date_label' => 'پنج‌شنبه ۲۸ آذر ۱۴۰۵',
			'time_label' => '۱۷:۰۰ تا ۲۳:۳۰',
			'location'   => 'کمپ رصدی حاشیه دریاچه حوض سلطان',
			'organizer'  => 'باشگاه کویرنوردی و نجوم قم',
			'price'      => '۲۸۰,۰۰۰ تومان (با ترانسفر)',
			'image_file' => 'event_astronomy_desert_1795948309892.jpg',
		),
	);

	foreach ( $events as $ev ) {
		if ( get_page_by_path( $ev['slug'], OBJECT, 'kojaqom_event' ) ) {
			continue;
		}
		$eid = wp_insert_post(
			array(
				'post_type'    => 'kojaqom_event',
				'post_status'  => 'publish',
				'post_name'    => $ev['slug'],
				'post_title'   => $ev['title'],
				'post_excerpt' => $ev['excerpt'],
				'post_content' => $ev['content'],
			)
		);
		if ( ! is_wp_error( $eid ) && $eid ) {
			update_post_meta( $eid, '_kojaqom_event_date_label', $ev['date_label'] );
			update_post_meta( $eid, '_kojaqom_event_time_label', $ev['time_label'] );
			update_post_meta( $eid, '_kojaqom_event_location', $ev['location'] );
			update_post_meta( $eid, '_kojaqom_event_organizer', $ev['organizer'] );
			update_post_meta( $eid, '_kojaqom_event_price', $ev['price'] );
			update_post_meta( $eid, '_kojaqom_event_status', 'upcoming' );
			update_post_meta( $eid, '_kojaqom_is_featured', '1' );
			update_post_meta( $eid, '_kojaqom_theme_image', $ev['image_file'] );
			++$summary['events'];
		}
	}

	// 6. Articles / Guides.
	$articles = array(
		array(
			'slug'       => 'one-day-trip-itinerary-qom',
			'title'      => 'برنامه سفر یک روزه به قم؛ از رازهای بازار کهنه تا عصر دلنشین در سالاریه',
			'excerpt'    => 'چگونه در ۱۲ ساعت مهم‌ترین شاهکارهای معماری، بازار سنتی، بهترین رستوران‌ها و خرید سوغات قم را تجربه کنیم؟',
			'content'    => '<p>شهر قم با تاریخ کهن چند هزار ساله گنجینه‌ای از دیدنی‌های اصیل است که در یک برنامه یک‌روزه منظم می‌توان اوج زیبایی‌های آن را لمس کرد.</p><p>صبح را با حضور در بافت تاریخی، تیمچه بزرگ بازار و سرای گذر خان آغاز کنید، برای ناهار به رستوران سنتی خادم در دورشهر بروید و عصر را در کافه‌های سالاریه و خرید سوهان اصیل در بلوار امین سپری نمایید.</p>',
			'image_file' => 'hero_qom_skyline_1794248980296.jpg',
		),
		array(
			'slug'       => 'authentic-qom-sohan-buying-guide',
			'title'      => 'راهنمای جامع تشخیص سوهان مرغوب؛ رازهای جوانه گندم و کره حیوانی اعلا',
			'excerpt'    => 'چگونه سوهان اصل قم را از نمونه‌های متفرقه تشخیص دهیم و تفاوت سوهان گل، لقمه و حبه‌ای چیست؟',
			'content'    => '<p>سوهان نماد شیرین شهر قم است که پخت آن به عصر قاجار بازمی‌گردد. مهم‌ترین فاکتور کیفیت سوهان، استفاده از روغن حیوانی خالص، جوانه گندم تازه و زعفران قائنات است.</p>',
			'image_file' => 'place_timcheh_bazaar_1794248980212.jpg',
		),
	);

	foreach ( $articles as $art ) {
		if ( get_page_by_path( $art['slug'], OBJECT, 'kojaqom_article' ) ) {
			continue;
		}
		$aid = wp_insert_post(
			array(
				'post_type'    => 'kojaqom_article',
				'post_status'  => 'publish',
				'post_name'    => $art['slug'],
				'post_title'   => $art['title'],
				'post_excerpt' => $art['excerpt'],
				'post_content' => $art['content'],
			)
		);
		if ( ! is_wp_error( $aid ) && $aid ) {
			update_post_meta( $aid, '_kojaqom_theme_image', $art['image_file'] );
			++$summary['articles'];
		}
	}

	// 7. Seed sample CRM operational records (only if empty so seeder stays idempotent).
	if ( 0 === (int) $wpdb->get_var( "SELECT COUNT(*) FROM {$t['leads']}" ) ) {
		$wpdb->insert(
			$t['leads'],
			array(
				'business_name'     => 'کافه کتاب صفاییه',
				'place_type'        => 'business',
				'category_slug'     => 'food-cafe',
				'neighborhood_slug' => 'safaeiyeh',
				'phone'             => '09123519090',
				'owner_name'        => 'رضا حسینی',
				'address'           => 'قم، خیابان صفاییه، کوچه ۲۳',
				'description'       => 'کافه کتاب تخصصی با فضای مطالعه و نوشیدنی گرم',
				'crm_stage'         => 'contacted',
				'status'            => 'pending',
				'source'            => 'website_form',
				'priority_score'    => 85,
				'estimated_value'   => 2400000,
				'created_at'        => current_time( 'mysql' ),
				'updated_at'        => current_time( 'mysql' ),
			),
			array( '%s', '%s', '%s', '%s', '%s', '%s', '%s', '%s', '%s', '%s', '%s', '%d', '%d', '%s', '%s' )
		);
		++$summary['crm_records'];
	}

	if ( ! empty( $owner_map['sohan'] ) && 0 === (int) $wpdb->get_var( "SELECT COUNT(*) FROM {$t['branches']}" ) ) {
		$wpdb->insert(
			$t['branches'],
			array(
				'owner_id'            => $owner_map['sohan'],
				'place_id'            => $place_map['sohan-haj-hossein-qom'] ?? null,
				'title'               => 'شعبه مرکزی خیابان ارم (حرم مطهر)',
				'manager_name'        => 'علی مقصودی',
				'phone'               => '02537755050',
				'neighborhood_slug'   => 'haram-center',
				'address'             => 'قم، خیابان ارم، نبش کوچه ۵، پلاک ۹۰',
				'working_hours_label' => '۰۷:۳۰ تا ۲۳:۳۰',
				'is_primary'          => 1,
				'status'              => 'active',
				'created_at'          => current_time( 'mysql' ),
			),
			array( '%d', '%d', '%s', '%s', '%s', '%s', '%s', '%s', '%d', '%s', '%s' )
		);
		++$summary['crm_records'];
	}

	if ( ! empty( $owner_map['arg'] ) && 0 === (int) $wpdb->get_var( "SELECT COUNT(*) FROM {$t['tasks']}" ) ) {
		$wpdb->insert(
			$t['tasks'],
			array(
				'title'         => 'پیگیری تمدید کمپین پاییزی عمارت ارگ سالاریه',
				'target_type'   => 'owner',
				'target_id'     => $owner_map['arg'],
				'target_name'   => 'گروه پذیرایی ارگ قم',
				'assignee_name' => 'تیم فروش کجاقم',
				'due_date'      => wp_date( 'Y-m-d', time() + 3 * DAY_IN_SECONDS ),
				'priority'      => 'high',
				'status'        => 'in_progress',
				'completed'     => 0,
				'created_at'    => current_time( 'mysql' ),
			),
			array( '%s', '%s', '%d', '%s', '%s', '%s', '%s', '%s', '%d', '%s' )
		);
		++$summary['crm_records'];
	}

	if ( ! empty( $owner_map['arg'] ) && ! empty( $place_map['arg-salariyeh-cafe-restaurant'] ) && 0 === (int) $wpdb->get_var( "SELECT COUNT(*) FROM {$t['campaigns']}" ) ) {
		$wpdb->insert(
			$t['campaigns'],
			array(
				'title'        => 'جایگاه ویژه VIP کافه رستوران ارگ سالاریه',
				'owner_id'     => $owner_map['arg'],
				'place_id'     => $place_map['arg-salariyeh-cafe-restaurant'],
				'slot_type'    => 'map_pin_vip',
				'status'       => 'active',
				'start_date'   => current_time( 'mysql' ),
				'end_date'     => wp_date( 'Y-m-d H:i:s', time() + 60 * DAY_IN_SECONDS ),
				'budget_toman' => 2400000,
				'impressions'  => 14200,
				'clicks'       => 890,
				'created_at'   => current_time( 'mysql' ),
			),
			array( '%s', '%d', '%d', '%s', '%s', '%s', '%s', '%d', '%d', '%d', '%s' )
		);
		++$summary['crm_records'];
	}

	// Seed 4 Curated Qom Collections (idempotent by slug).
	$collections = array(
		array(
			'slug'       => 'best-cafes-salariyeh-qom',
			'title'      => 'بهترین کافه‌ها و رستوران‌های سالاریه و دورشهر قم',
			'excerpt'    => 'گلچینی از محبوب‌ترین کافه‌رستوران‌ها و فضاهای دنج قم برای دورهمی، قرار کاری و شام خانوادگی.',
			'content'    => 'در این کالکشن دست‌چین‌شده، باکیفیت‌ترین کافه‌ها و رستوران‌های محدوده سالاریه و خیابان دورشهر قم را با امتیاز واقعی کاربران و جزئیات کامل گردآوری کرده‌ایم.',
			'scope'      => 'physical',
			'badge'      => 'منتخب تحریریه',
			'featured'   => '1',
			'image_file' => 'place_cafe_restaurant_1794248981879.jpg',
			'places'     => array( 'arg-salariyeh-cafe-restaurant', 'khadem-traditional-restaurant', 'asr-e-jadid-shopping-center' ),
		),
		array(
			'slug'       => 'pilgrim-guide-around-haram-qom',
			'title'      => 'راهنمای زائران و گردشگران اطراف حرم مطهر و بازار کهنه',
			'excerpt'    => 'اقامتگاه‌ها، جاذبه‌های تاریخی پیاده از حرم، سرای گذر خان و بازار قدیمی قم در یک نگاه.',
			'content'    => 'اگر مسافر یا زائر شهر قم هستید، این راهنمای موضوعی بهترین مکان‌های اقامتی، تاریخی و خرید سوغات در فاصله کوتاه تا حرم مطهر حضرت معصومه (س) را معرفی می‌کند.',
			'scope'      => 'physical',
			'badge'      => 'راهنمای زائران',
			'featured'   => '1',
			'image_file' => 'place_timcheh_bazaar_1794248980212.jpg',
			'places'     => array( 'timcheh-bozorg-bazaar-qom', 'gozar-khan-qom', 'hotel-khorshid-haram-qom', 'sohan-haj-hossein-qom' ),
		),
		array(
			'slug'       => 'qom-online-stores-guide',
			'title'      => 'برترین فروشگاه‌ها و کسب‌وکارهای آنلاین معتبر قم',
			'excerpt'    => 'فروشگاه‌های اینترنتی، پیج‌های تاییدشده و خدمات غیرحضوری قم با ارسال درون‌شهری و سراسری.',
			'content'    => 'مجموعه‌ای از کسب‌وکارهای آنلاین فعال و تاییدشده شهر قم که بدون نیاز به مراجعه حضوری سفارش شما را با پیک درون‌شهری یا پست سراسری تحویل می‌دهند.',
			'scope'      => 'online',
			'badge'      => 'ویژه آنلاین قم',
			'featured'   => '1',
			'image_file' => 'place_shopping_mall_1794248982201.jpg',
			'places'     => array( 'qom-sohan-online-shop' ),
		),
		array(
			'slug'       => 'qom-souvenirs-and-handicrafts',
			'title'      => 'بهترین مراکز خرید سوهان اصیل و صنایع دستی قم',
			'excerpt'    => 'از فروشگاه‌های قدیمی بلوار امین و بازار کهنه تا سفارش آنلاین سوهان تازه قم.',
			'content'    => 'برای خرید سوهان ممتاز با روغن حیوانی و صنایع دستی اصیل قم مانند خرمهره و فرش دستباف، این فهرست منتخب را از دست ندهید.',
			'scope'      => 'mixed',
			'badge'      => 'سوغات اصیل قم',
			'featured'   => '1',
			'image_file' => 'event_cultural_festival_1795948309558.jpg',
			'places'     => array( 'sohan-haj-hossein-qom', 'qom-sohan-online-shop', 'timcheh-bozorg-bazaar-qom', 'gozar-khan-qom' ),
		),
	);

	foreach ( $collections as $col ) {
		if ( get_page_by_path( $col['slug'], OBJECT, 'kojaqom_collection' ) ) {
			continue;
		}
		$cid = wp_insert_post(
			array(
				'post_type'    => 'kojaqom_collection',
				'post_status'  => 'publish',
				'post_name'    => $col['slug'],
				'post_title'   => $col['title'],
				'post_excerpt' => $col['excerpt'],
				'post_content' => $col['content'],
			)
		);
		if ( is_wp_error( $cid ) || ! $cid ) {
			continue;
		}
		$linked_ids = array();
		foreach ( $col['places'] as $pslug ) {
			if ( ! empty( $place_map[ $pslug ] ) ) {
				$linked_ids[] = (int) $place_map[ $pslug ];
			}
		}
		update_post_meta( $cid, '_kojaqom_collection_scope', $col['scope'] );
		update_post_meta( $cid, '_kojaqom_collection_badge', $col['badge'] );
		update_post_meta( $cid, '_kojaqom_is_featured', $col['featured'] );
		update_post_meta( $cid, '_kojaqom_collection_place_ids', implode( ',', $linked_ids ) );
		if ( ! empty( $col['image_file'] ) ) {
			$att_id = kojaqom_seed_sideload_local_image( $col['image_file'], (int) $cid, $col['title'] );
			if ( $att_id > 0 ) {
				set_post_thumbnail( (int) $cid, $att_id );
			}
		}
		++$summary['crm_records'];
	}

	// Seed 3 sample Timed Discounts / Coupons (physical + online) if table is empty.
	if ( 0 === (int) $wpdb->get_var( "SELECT COUNT(*) FROM {$t['offers']}" ) ) {
		$now_sql     = current_time( 'mysql' );
		$seed_offers = array(
			array(
				'owner_id'       => (int) ( $owner_map['arg'] ?? 0 ),
				'place_id'       => (int) ( $place_map['arg-salariyeh-cafe-restaurant'] ?? 0 ),
				'title'          => 'تخفیف ویژه منوی عصرانه و نوشیدنی‌های تخصصی ارگ',
				'description'    => 'با ارائه این کد در مراجعه حضوری از ساعت ۱۶ تا ۲۰ از ۲۰ درصد تخفیف منوی کافه بهره‌مند شوید.',
				'coupon_code'    => 'ARG20',
				'discount_label' => '۲۰٪ تخفیف',
				'offer_scope'    => 'in_person',
				'days'           => 25,
			),
			array(
				'owner_id'       => (int) ( $owner_map['sohan'] ?? 0 ),
				'place_id'       => (int) ( $place_map['sohan-haj-hossein-qom'] ?? 0 ),
				'title'          => 'پک هدیه سوهان لقمه‌ای ویژه زائران و کاربران کجاقم',
				'description'    => 'قابل استفاده در خریدهای حضوری و تلفنی بالای ۵۰۰ هزار تومان در شعبه بلوار امین.',
				'coupon_code'    => 'SOHAN15',
				'discount_label' => '۱۵٪ تخفیف',
				'offer_scope'    => 'both',
				'days'           => 30,
			),
			array(
				'owner_id'       => (int) ( $owner_map['saedinia'] ?? 0 ),
				'place_id'       => (int) ( $place_map['qom-sohan-online-shop'] ?? 0 ),
				'title'          => 'ارسال رایگان + ۱۰٪ تخفیف اولین سفارش آنلاین سوهان قم',
				'description'    => 'کد تخفیف اختصاصی ویژه سفارش اینترنتی از فروشگاه آنلاین سوهان و گز سنتی قم با ارسال سریع درون‌شهری.',
				'coupon_code'    => 'QOMONLINE10',
				'discount_label' => '۱۰٪ تخفیف + ارسال رایگان',
				'offer_scope'    => 'online',
				'days'           => 20,
			),
		);
		foreach ( $seed_offers as $so ) {
			if ( $so['place_id'] <= 0 ) {
				continue;
			}
			$wpdb->insert(
				$t['offers'],
				array(
					'owner_id'       => $so['owner_id'],
					'place_id'       => $so['place_id'],
					'title'          => $so['title'],
					'description'    => $so['description'],
					'coupon_code'    => $so['coupon_code'],
					'discount_label' => $so['discount_label'],
					'offer_scope'    => $so['offer_scope'],
					'starts_at'      => $now_sql,
					'expires_at'     => wp_date( 'Y-m-d 23:59:59', time() + $so['days'] * DAY_IN_SECONDS ),
					'status'         => 'active',
					'usage_clicks'   => 0,
					'created_at'     => $now_sql,
					'updated_at'     => $now_sql,
				),
				array( '%d', '%d', '%s', '%s', '%s', '%s', '%s', '%s', '%s', '%s', '%d', '%s', '%s' )
			);
			++$summary['crm_records'];
		}
	}

	update_option( 'kojaqom_demo_seeded', 1 );

	return $summary;
}
