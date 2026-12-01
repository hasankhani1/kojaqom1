<?php
/**
 * KojaQom PHP Release Builder & Verifier (v2.3.0).
 *
 * 1) Syntax-checks EVERY PHP file across `kojaqom/`, `kojaqom-core/`, and `tests/` with `php -l`.
 * 2) Runs `tests/smoke-test.php` to verify full WordPress runtime registration.
 * 3) Verifies local self-hosted Vazirmatn `.woff2` fonts & local Leaflet 1.9.4 assets.
 * 4) Generates lightweight 1200x900 WordPress `kojaqom/screenshot.jpg` via PHP GD.
 * 5) Builds clean, single-bundled installable ZIP archives in `public/releases/`:
 *    - kojaqom-theme-v2.3.0.zip
 *    - kojaqom-core-v2.3.0.zip
 *    - kojaqom-wordpress-release-v2.3.0.zip (contains installable ZIPs + Persian install guide — zero duplication)
 */

declare(strict_types=1);

$version     = '2.3.0';
$releaseRoot = __DIR__;
$projectRoot = dirname( $releaseRoot );
$themeDir    = $releaseRoot . '/kojaqom';
$pluginDir   = $releaseRoot . '/kojaqom-core';
$imagesDst   = $themeDir . '/assets/images';
$fontsDst    = $themeDir . '/assets/fonts';
$leafletDst  = $themeDir . '/assets/vendor/leaflet';
$distDir     = $projectRoot . '/public/releases';
$lintOnly    = in_array( '--lint-only', $argv ?? array(), true );

echo "=== KojaQom PHP Release Verification & Packager v{$version} (PHP " . PHP_VERSION . ") ===\n";

// 1. Lint every PHP file.
$phpFiles = array();
foreach ( array( $themeDir, $pluginDir, $releaseRoot . '/tests' ) as $scanRoot ) {
	if ( ! is_dir( $scanRoot ) ) {
		continue;
	}
	$iter = new RecursiveIteratorIterator( new RecursiveDirectoryIterator( $scanRoot ) );
	foreach ( $iter as $file ) {
		if ( $file->isFile() && 'php' === strtolower( $file->getExtension() ) ) {
			$phpFiles[] = $file->getPathname();
		}
	}
}
sort( $phpFiles );

$errors = 0;
foreach ( $phpFiles as $phpFile ) {
	$out  = array();
	$code = 0;
	exec( 'php -l ' . escapeshellarg( $phpFile ) . ' 2>&1', $out, $code );
	$rel = str_replace( $releaseRoot . '/', '', $phpFile );
	if ( 0 !== $code ) {
		echo "[FAIL] {$rel}: " . implode( ' ', $out ) . "\n";
		++$errors;
	} else {
		echo "[OK]   {$rel}\n";
	}
}

if ( $errors > 0 ) {
	fwrite( STDERR, "PHP lint failed on {$errors} file(s).\n" );
	exit( 1 );
}
echo 'Verified ' . count( $phpFiles ) . " PHP files with 0 syntax errors.\n";

// 2. Run PHP Runtime Smoke Test.
$smokeOut  = array();
$smokeCode = 0;
exec( 'php ' . escapeshellarg( $releaseRoot . '/tests/smoke-test.php' ) . ' 2>&1', $smokeOut, $smokeCode );
echo implode( "\n", $smokeOut ) . "\n";
if ( 0 !== $smokeCode ) {
	fwrite( STDERR, "Runtime smoke test failed.\n" );
	exit( 1 );
}

// 3. Verify WordPress headers & self-hosted assets.
$styleCss   = (string) file_get_contents( $themeDir . '/style.css' );
$pluginMain = (string) file_get_contents( $pluginDir . '/kojaqom-core.php' );
if ( strpos( $styleCss, 'Theme Name:' ) === false || strpos( $pluginMain, 'Plugin Name:' ) === false ) {
	fwrite( STDERR, "Missing mandatory WordPress Theme/Plugin headers.\n" );
	exit( 1 );
}
if ( ! file_exists( $leafletDst . '/leaflet.js' ) || ! file_exists( $leafletDst . '/leaflet.markercluster.js' ) ) {
	fwrite( STDERR, "Missing self-hosted Leaflet assets in kojaqom/assets/vendor/leaflet/.\n" );
	exit( 1 );
}
if ( count( glob( $fontsDst . '/*.woff2' ) ?: array() ) < 6 ) {
	fwrite( STDERR, "Missing self-hosted Vazirmatn WOFF2 font files.\n" );
	exit( 1 );
}

if ( $lintOnly ) {
	echo "Lint & smoke check passed.\n";
	exit( 0 );
}

// 4. Generate lightweight official WordPress 1200x900 screenshot.jpg via PHP GD (~100 KB vs 1.5 MB PNG).
@unlink( $themeDir . '/screenshot.png' );
$heroSrcPath = $imagesDst . '/hero_qom_skyline_1794248980296.jpg';
if ( function_exists( 'imagecreatetruecolor' ) && file_exists( $heroSrcPath ) ) {
	$srcImg = @imagecreatefromjpeg( $heroSrcPath );
	if ( $srcImg ) {
		$canvas = imagecreatetruecolor( 1200, 900 );
		$sw     = imagesx( $srcImg );
		$sh     = imagesy( $srcImg );
		imagecopyresampled( $canvas, $srcImg, 0, 0, 0, 0, 1200, 900, $sw, $sh );

		imagealphablending( $canvas, true );
		$overlay = imagecolorallocatealpha( $canvas, 15, 23, 42, 30 );
		imagefilledrectangle( $canvas, 0, 740, 1200, 900, $overlay );
		$accent = imagecolorallocate( $canvas, 13, 148, 136 );
		imagefilledrectangle( $canvas, 0, 736, 1200, 744, $accent );
		$white = imagecolorallocate( $canvas, 255, 255, 255 );
		$amber = imagecolorallocate( $canvas, 251, 191, 36 );
		imagestring( $canvas, 5, 48, 780, 'KojaQom WordPress Theme v' . $version . ' (RTL | Qom City Discovery & CRM)', $white );
		imagestring( $canvas, 4, 48, 822, 'Self-Hosted Map & Fonts • Payments Ledger • Email/SMS Hooks • SEO JSON-LD • Reports CSV', $amber );

		imageinterlace( $canvas, true );
		imagejpeg( $canvas, $themeDir . '/screenshot.jpg', 82 );
		imagedestroy( $canvas );
		imagedestroy( $srcImg );
		echo "Generated lightweight 1200x900 kojaqom/screenshot.jpg.\n";
	}
}

// 5. Package clean ZIP archives (no double-bundling, no dev/test files).
if ( ! class_exists( 'ZipArchive' ) ) {
	fwrite( STDERR, "PHP zip extension is required.\n" );
	exit( 1 );
}

if ( ! is_dir( $distDir ) ) {
	mkdir( $distDir, 0755, true );
}

foreach ( glob( $distDir . '/*.zip' ) ?: array() as $oldZip ) {
	@unlink( $oldZip );
}

function addDirToZip( ZipArchive $zip, string $sourceDir, string $zipPrefix ): int {
	$count = 0;
	$iter  = new RecursiveIteratorIterator(
		new RecursiveDirectoryIterator( $sourceDir, RecursiveDirectoryIterator::SKIP_DOTS ),
		RecursiveIteratorIterator::LEAVES_ONLY
	);
	foreach ( $iter as $file ) {
		if ( ! $file->isFile() ) {
			continue;
		}
		$filePath = $file->getPathname();
		$relPath  = substr( $filePath, strlen( $sourceDir ) + 1 );
		$zip->addFile( $filePath, $zipPrefix . '/' . str_replace( '\\', '/', $relPath ) );
		++$count;
	}
	return $count;
}

$themeZipPath = $distDir . "/kojaqom-theme-v{$version}.zip";
$zipTheme     = new ZipArchive();
$zipTheme->open( $themeZipPath, ZipArchive::CREATE | ZipArchive::OVERWRITE );
$themeCount = addDirToZip( $zipTheme, $themeDir, 'kojaqom' );
$zipTheme->close();

$pluginZipPath = $distDir . "/kojaqom-core-v{$version}.zip";
$zipPlugin     = new ZipArchive();
$zipPlugin->open( $pluginZipPath, ZipArchive::CREATE | ZipArchive::OVERWRITE );
$pluginCount = addDirToZip( $zipPlugin, $pluginDir, 'kojaqom-core' );
$zipPlugin->close();

// Clean Master Release Bundle: installable ZIPs + Persian installation guide only (no duplicate raw trees).
$fullZipPath = $distDir . "/kojaqom-wordpress-release-v{$version}.zip";
$zipFull     = new ZipArchive();
$zipFull->open( $fullZipPath, ZipArchive::CREATE | ZipArchive::OVERWRITE );
$zipFull->addFile( $releaseRoot . '/README-INSTALL-FA.txt', 'README-INSTALL-FA.txt' );
$zipFull->addFile( $themeZipPath, "installable-zips/kojaqom-theme-v{$version}.zip" );
$zipFull->addFile( $pluginZipPath, "installable-zips/kojaqom-core-v{$version}.zip" );
$zipFull->close();

echo sprintf( "Built %s (%d files, %.1f KB)\n", basename( $themeZipPath ), $themeCount, filesize( $themeZipPath ) / 1024 );
echo sprintf( "Built %s (%d files, %.1f KB)\n", basename( $pluginZipPath ), $pluginCount, filesize( $pluginZipPath ) / 1024 );
echo sprintf( "Built %s (%.1f KB)\n", basename( $fullZipPath ), filesize( $fullZipPath ) / 1024 );
echo "=== Release Packaging v{$version} Complete ===\n";
