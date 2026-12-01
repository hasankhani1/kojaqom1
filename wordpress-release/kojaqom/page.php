<?php
/**
 * Standard Page & Shortcode Page Template.
 *
 * @package KojaQom
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

get_header();

while ( have_posts() ) :
	the_post();
	$raw_content      = (string) get_post_field( 'post_content', get_the_ID() );
	$has_own_heading  = (bool) preg_match( '/\[kojaqom_(?!map\b)[a-z_]+/', $raw_content );
	?>
	<section class="kq-section kq-container">
		<?php if ( ! $has_own_heading ) : ?>
			<div class="kq-page-header">
				<h1><?php the_title(); ?></h1>
			</div>
		<?php endif; ?>
		<div class="kq-page-content">
			<?php the_content(); ?>
		</div>
	</section>
	<?php
endwhile;

get_footer();
