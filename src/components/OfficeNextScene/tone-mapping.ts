import { ShaderChunk } from "three";

/**
 * Imported for its side effect by scene-content.tsx: replaces three's AgXToneMapping with
 * Blender's AgX view transform (AgX Base sRGB, Rec.1886) plus the "AgX - Medium High Contrast"
 * look, from the same OCIO config the Cycles references use. The input is linear Rec.709 and
 * the output is display-linear Rec.709, so the renderer's sRGB output encodes it as Blender
 * encodes the Rec.1886 LUT result.
 */
const FUNCTION_START = "vec3 AgXToneMapping( vec3 color ) {";
// The bundled three drops GLSL comments, so the next function is the end marker.
const FUNCTION_END = "vec3 NeutralToneMapping( vec3 color ) {";

const IMPLEMENTATION = /* glsl */ `// AgX - Medium High Contrast look sits in the 25-stop AgX Log space (middle grey at 0.4).
const mat3 AGX_SRGB_TO_REC2020 = mat3(
	vec3( 0.6274038959346989, 0.06909728935823205, 0.016391438875150294 ),
	vec3( 0.32928303837788375, 0.9195403950754587, 0.08801330787722594 ),
	vec3( 0.04331306568741719, 0.011362315566309152, 0.8955952532476238 )
);
const mat3 AGX_REC2020_TO_SRGB = mat3(
	vec3( 1.660491002108435, - 0.12455047452159074, - 0.018150763354905317 ),
	vec3( - 0.5876411387885498, 1.1328998971259603, - 0.10057889800800762 ),
	vec3( - 0.07284986331988486, - 0.008349422604369452, 1.118729661362913 )
);
const mat3 AGX_INSET = mat3(
	vec3( 0.8566271562887791, 0.1373189722835517, 0.11189820804517955 ),
	vec3( 0.09512124540253478, 0.761241987009081, 0.07679941456251739 ),
	vec3( 0.048251598308686, 0.10143904070736745, 0.8113023773923032 )
);
const mat3 AGX_INSET_INV = mat3(
	vec3( 1.1974410719513282, - 0.19647462566858764, - 0.1465574085281157 ),
	vec3( - 0.14426152214751012, 1.3540951390274547, - 0.10828405113695676 ),
	vec3( - 0.053179549803817824, - 0.15762051335886718, 1.2548414596650723 )
);
const mat3 AGX_OUTSET = mat3(
	vec3( 1.1271005696301195, - 0.14132975442135334, - 0.14132975442135348 ),
	vec3( - 0.11060663857826031, 1.1578236854732125, - 0.11060663857826054 ),
	vec3( - 0.016493931051858916, - 0.016493931051858812, 1.251936392999614 )
);
const vec3 AGX_LUMA2020 = vec3( 0.2589235355689848, 0.6104985346066525, 0.13057792982436284 );
const vec3 AGX_LUMA709_IN_2020 = vec3( 0.20677378901881985, 0.6581297877444917, 0.13509642323668852 );

vec3 officeAgxGuard2020( vec3 rgb ) {
	float maxRgb = max( rgb.r, max( rgb.g, rgb.b ) );
	vec3 inv = maxRgb - rgb;
	float maxInv = max( inv.r, max( inv.g, inv.b ) );
	float yComp = maxInv - dot( inv, AGX_LUMA2020 ) + dot( rgb, AGX_LUMA2020 );
	float offset = max( - min( rgb.r, min( rgb.g, rgb.b ) ), 0.0 );
	vec3 ro = rgb + offset;
	float maxRo = max( ro.r, max( ro.g, ro.b ) );
	vec3 invRo = maxRo - ro;
	float yNew = max( invRo.r, max( invRo.g, invRo.b ) ) - dot( invRo, AGX_LUMA2020 ) + dot( ro, AGX_LUMA2020 );
	return yNew > yComp ? ro * ( yComp / yNew ) : ro;
}

vec3 officeAgxGuard709( vec3 rgb ) {
	float maxRgb = max( rgb.r, max( rgb.g, rgb.b ) );
	vec3 inv = maxRgb - rgb;
	float maxInv = max( inv.r, max( inv.g, inv.b ) );
	float yComp = maxInv - dot( inv, AGX_LUMA709_IN_2020 ) + dot( rgb, AGX_LUMA709_IN_2020 );
	float t = clamp( pow( max( dot( rgb, AGX_LUMA709_IN_2020 ), 0.0 ), 0.08 ), 0.0, 1.0 );
	float y = mix( yComp, dot( rgb, AGX_LUMA709_IN_2020 ), t );
	float offset = max( - min( rgb.r, min( rgb.g, rgb.b ) ), 0.0 );
	vec3 ro = rgb + offset;
	float maxRo = max( ro.r, max( ro.g, ro.b ) );
	vec3 invRo = maxRo - ro;
	float rawNew = dot( ro, AGX_LUMA709_IN_2020 );
	float yCompNew = max( invRo.r, max( invRo.g, invRo.b ) ) - dot( invRo, AGX_LUMA709_IN_2020 ) + rawNew;
	float tNew = clamp( pow( max( rawNew, 0.0 ), 0.08 ), 0.0, 1.0 );
	float yNew = mix( yCompNew, rawNew, tNew );
	return ro * ( yNew > y ? y / max( yNew, 1e-30 ) : 1.0 );
}

vec3 officeAgxRgbToHsv( vec3 c ) {
	float mx = max( c.r, max( c.g, c.b ) );
	float mn = min( c.r, min( c.g, c.b ) );
	float d = mx - mn;
	float h = 0.0;
	if ( d > 0.0 ) {
		if ( mx == c.r ) h = mod( ( c.g - c.b ) / d, 6.0 );
		else if ( mx == c.g ) h = ( c.b - c.r ) / d + 2.0;
		else h = ( c.r - c.g ) / d + 4.0;
	}
	return vec3( h / 6.0, mx > 0.0 ? d / mx : 0.0, mx );
}

vec3 officeAgxHsvToRgb( vec3 hsv ) {
	float h = hsv.x * 6.0;
	float c = hsv.z * hsv.y;
	float x = c * ( 1.0 - abs( mod( h, 2.0 ) - 1.0 ) );
	vec3 rgb;
	if ( h < 1.0 ) rgb = vec3( c, x, 0.0 );
	else if ( h < 2.0 ) rgb = vec3( x, c, 0.0 );
	else if ( h < 3.0 ) rgb = vec3( 0.0, c, x );
	else if ( h < 4.0 ) rgb = vec3( 0.0, x, c );
	else if ( h < 5.0 ) rgb = vec3( x, 0.0, c );
	else rgb = vec3( c, 0.0, x );
	return rgb + ( hsv.z - c );
}

float officeAgxSigmoid( float x ) {
	if ( x < 0.6060606060606061 ) {
		float v = - 4.242714325608865 * ( x - 0.6060606060606061 );
		return - 0.5656756066543746 * ( v / pow( 1.0 + pow( v, 1.5 ), 1.0 / 1.5 ) ) + 0.4894370895738783;
	}
	float v = 3.355712738751736 * ( x - 0.6060606060606061 );
	return 0.7151982862790444 * ( v / pow( 1.0 + pow( v, 1.5 ), 1.0 / 1.5 ) ) + 0.4894370895738783;
}

vec3 AgXToneMapping( vec3 color ) {
	color *= toneMappingExposure;

	// Look: contrast 1.2 around middle grey in 25-stop AgX Log space.
	vec3 c = AGX_SRGB_TO_REC2020 * color;
	c = officeAgxGuard2020( c );
	c = AGX_INSET * c;
	vec3 u = clamp( ( log2( max( c, vec3( 1e-10 ) ) ) + 12.47393 ) / 25.0, 0.0, 1.0 );
	u = ( u - 0.4 ) * 1.2 + 0.4;
	c = exp2( u * 25.0 - 12.47393 );
	c = AGX_INSET_INV * c;
	c = AGX_REC2020_TO_SRGB * c;

	// AgX Base image formation in Rec.2020, then back to Rec.709.
	c = AGX_SRGB_TO_REC2020 * c;
	c = officeAgxGuard2020( c );
	c = AGX_INSET * c;
	vec3 pre = officeAgxRgbToHsv( c );
	vec3 logc = clamp( ( log2( max( c, vec3( 1e-10 ) ) / 0.18 ) + 10.0 ) / 16.5, 0.0, 1.0 );
	vec3 s = vec3( officeAgxSigmoid( logc.r ), officeAgxSigmoid( logc.g ), officeAgxSigmoid( logc.b ) );
	s = pow( max( s, vec3( 0.0 ) ), vec3( 2.4 ) );
	vec3 post = officeAgxRgbToHsv( s );
	float dh = post.x - pre.x;
	if ( dh > 0.5 ) dh -= 1.0;
	else if ( dh < - 0.5 ) dh += 1.0;
	post.x = mod( pre.x + 0.4 * dh, 1.0 );
	c = officeAgxHsvToRgb( post );
	c = AGX_OUTSET * c;
	c = AGX_REC2020_TO_SRGB * c;
	c = officeAgxGuard709( c );
	return clamp( c, 0.0, 1.0 );
}

`;

const chunk = ShaderChunk.tonemapping_pars_fragment;
const start = chunk.indexOf(FUNCTION_START);
const end = chunk.indexOf(FUNCTION_END);
if (start !== -1 && end > start && !chunk.includes("officeAgxSigmoid")) {
  ShaderChunk.tonemapping_pars_fragment = chunk.slice(0, start) + IMPLEMENTATION + chunk.slice(end);
} else if (!chunk.includes("officeAgxSigmoid")) {
  // A three.js upgrade moved the markers: the scene falls back to stock AgX and no longer matches Cycles.
  console.warn("office-next: AgX tone-mapping patch not applied; three's tonemapping chunk changed.");
}

export {};
