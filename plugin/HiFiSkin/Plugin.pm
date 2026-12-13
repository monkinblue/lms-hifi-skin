package Plugins::HiFiSkin::Plugin;

#
# Silverface Hi-Fi Skin for Lyrion Music Server (LMS)
#
# Standalone 1970s Silverface Hi-Fi receiver and analog VU meter web skin
# served at http://<lms-host>:9000/hifi/
# Compatible with LMS 8.x and Lyrion Music Server 9.x.
#
# MIT License.
#

use strict;
use warnings;

use base qw(Slim::Plugin::Base);

use Cwd qw(realpath);
use File::Basename qw(dirname);
use File::Spec::Functions qw(catdir catfile);
use HTTP::Status qw(
	RC_OK
	RC_MOVED_PERMANENTLY
	RC_NOT_MODIFIED
	RC_FORBIDDEN
	RC_NOT_FOUND
	RC_METHOD_NOT_ALLOWED
);
use URI::Escape qw(uri_unescape);

use Slim::Control::Request;
use Slim::Utils::Log;
use Slim::Utils::Prefs;
use Slim::Web::HTTP;
use Slim::Web::Pages;

my $log = Slim::Utils::Log->addLogCategory({
	'category'     => 'plugin.hifiskin',
	'defaultLevel' => 'ERROR',
	'description'  => 'PLUGIN_HIFISKIN',
});

my $serverprefs = preferences('server');

# Matches /hifi without trailing slash so query strings (e.g. ?demo=1, ?player=...) redirect cleanly.
my $HIFI_BARE_RE      = qr{^/hifi$}i;
# Fallback static asset handler in case bundled assets are requested under /hifi/assets/.
my $HIFI_ASSETS_RE    = qr{^/hifi/assets/(.+)$}i;
# Fallback for top-level non-HTML skin files (e.g. /hifi/favicon.svg or /hifi/manifest.webmanifest).
my $HIFI_TOP_ASSET_RE = qr{^/hifi/([^/]+\.(?:svg|png|jpe?g|ico|webmanifest|json))$}i;

my %MIME_TYPES = (
	'html'        => 'text/html; charset=utf-8',
	'htm'         => 'text/html; charset=utf-8',
	'js'          => 'text/javascript; charset=utf-8',
	'mjs'         => 'text/javascript; charset=utf-8',
	'css'         => 'text/css; charset=utf-8',
	'json'        => 'application/json; charset=utf-8',
	'map'         => 'application/json; charset=utf-8',
	'webmanifest' => 'application/manifest+json; charset=utf-8',
	'svg'         => 'image/svg+xml',
	'png'         => 'image/png',
	'jpg'         => 'image/jpeg',
	'jpeg'        => 'image/jpeg',
	'gif'         => 'image/gif',
	'webp'        => 'image/webp',
	'ico'         => 'image/x-icon',
	'woff2'       => 'font/woff2',
	'woff'        => 'font/woff',
	'ttf'         => 'font/ttf',
	'otf'         => 'font/otf',
	'eot'         => 'application/vnd.ms-fontobject',
	'txt'         => 'text/plain; charset=utf-8',
	'xml'         => 'application/xml; charset=utf-8',
);

my $HIFI_HTML_DIR = catdir(dirname(__FILE__), 'HTML', 'hifi');

sub getDisplayName {
	return 'PLUGIN_HIFISKIN';
}

# Web-only skin plugin: do not add an entry to hardware Squeezebox player LCD menus.
sub playerMenu {
	return;
}

sub initPlugin {
	my $class = shift;

	$class->SUPER::initPlugin(@_);

	if (main::WEBUI()) {
		Slim::Control::Request::executeRequest(undef, [ 'artworkspec', 'add', '300x300_o', 'Silverface Hi-Fi Skin' ]);
		if ($serverprefs->get('precacheHiDPIArtwork')) {
			Slim::Control::Request::executeRequest(undef, [ 'artworkspec', 'add', '600x600_o', 'Silverface Hi-Fi Skin (HiDPI)' ]);
		}
	}

	main::INFOLOG() && $log->is_info && $log->info('Initialized Silverface Hi-Fi Skin plugin');
}

sub webPages {
	my $class = shift;

	# Redirect /hifi -> /hifi/ while preserving query parameters (e.g. /hifi?demo=1).
	Slim::Web::Pages->addRawFunction($HIFI_BARE_RE, \&_handleBareRedirect);

	# Serve /hifi/assets/* and top-level /hifi/*.{svg,png,jpg,ico,webmanifest,json}
	# with explicit MIME types and binary-safe I/O (scoped strictly under /hifi/ to avoid
	# colliding with other installed LMS skins).
	Slim::Web::Pages->addRawFunction($HIFI_ASSETS_RE, \&_handleHifiAsset);
	Slim::Web::Pages->addRawFunction($HIFI_TOP_ASSET_RE, \&_handleHifiTopAsset);
}

sub _handleBareRedirect {
	my ($httpClient, $response) = @_;
	return unless $httpClient && $httpClient->connected;

	my $request  = $response->request;
	my $query    = $request->uri->query;
	my $location = (defined $query && length $query) ? "/hifi/?$query" : '/hifi/';
	my $body     = "Redirecting to $location\n";

	$response->code(RC_MOVED_PERMANENTLY);
	$response->header('Location' => $location);
	$response->content_type('text/plain; charset=utf-8');
	$response->content_length(length($body));

	Slim::Web::HTTP::addHTTPResponse($httpClient, $response, \$body, 1, 0);
}

sub _handleHifiAsset {
	my ($httpClient, $response) = @_;
	return unless $httpClient && $httpClient->connected;

	my $path = $response->request->uri->path || '';
	if ($path =~ $HIFI_ASSETS_RE) {
		my @dirs = (
			catdir($HIFI_HTML_DIR, 'assets'),
			catdir($HIFI_HTML_DIR, 'html', 'assets'),
		);
		_serveStaticFile($httpClient, $response, \@dirs, $1, 'public, max-age=31536000, immutable');
		return;
	}

	_sendTextError($httpClient, $response, RC_NOT_FOUND, 'Not Found');
}

sub _handleHifiTopAsset {
	my ($httpClient, $response) = @_;
	return unless $httpClient && $httpClient->connected;

	my $path = $response->request->uri->path || '';
	if ($path =~ $HIFI_TOP_ASSET_RE) {
		_serveStaticFile($httpClient, $response, [ $HIFI_HTML_DIR ], $1, 'public, max-age=3600');
		return;
	}

	_sendTextError($httpClient, $response, RC_NOT_FOUND, 'Not Found');
}

sub _serveStaticFile {
	my ($httpClient, $response, $baseDirsRef, $rawRelPath, $cacheControl) = @_;
	$cacheControl ||= 'public, max-age=3600';

	my $request = $response->request;
	my $method  = uc($request->method || 'GET');
	if ($method ne 'GET' && $method ne 'HEAD') {
		$response->header('Allow' => 'GET, HEAD');
		_sendTextError($httpClient, $response, RC_METHOD_NOT_ALLOWED, 'Method Not Allowed');
		return;
	}

	my $relPath = uri_unescape($rawRelPath || '');
	if ($relPath eq '' || $relPath =~ m{[\0\\]} || $relPath =~ m{^/}) {
		_sendTextError($httpClient, $response, RC_FORBIDDEN, 'Forbidden');
		return;
	}

	my @segments = grep { length $_ } split m{/}, $relPath;
	if (!@segments || grep { $_ eq '.' || $_ eq '..' } @segments) {
		_sendTextError($httpClient, $response, RC_FORBIDDEN, 'Forbidden');
		return;
	}

	my @baseDirs = ref($baseDirsRef) eq 'ARRAY' ? @{$baseDirsRef} : ($baseDirsRef);
	my $fileReal;
	my $sawForbidden = 0;

	for my $baseDir (@baseDirs) {
		next unless defined $baseDir;
		my $rootReal = realpath($baseDir);
		next unless $rootReal && -d $rootReal;

		my $candidate = catfile($rootReal, @segments);
		my $resolved  = realpath($candidate);
		next unless $resolved && -f $resolved && -r $resolved;

		if (!_isWithinDirectory($rootReal, $resolved)) {
			$sawForbidden = 1;
			next;
		}

		$fileReal = $resolved;
		last;
	}

	if (!$fileReal) {
		if ($sawForbidden) {
			_sendTextError($httpClient, $response, RC_FORBIDDEN, 'Forbidden');
		}
		else {
			_sendTextError($httpClient, $response, RC_NOT_FOUND, 'Not Found');
		}
		return;
	}

	my @stat  = stat($fileReal);
	my $size  = $stat[7];
	my $mtime = $stat[9];
	my $etag  = sprintf('"%x-%x"', $size, $mtime);

	$response->etag($etag);
	$response->last_modified($mtime) if defined $mtime;
	$response->header('Cache-Control' => $cacheControl);
	$response->header('X-Content-Type-Options' => 'nosniff');

	my $ifNoneMatch = $request->header('If-None-Match');
	if (_etagMatches($ifNoneMatch, $etag)) {
		my $empty = '';
		$response->code(RC_NOT_MODIFIED);
		Slim::Web::HTTP::addHTTPResponse($httpClient, $response, \$empty, 1, 0);
		return;
	}

	my $contentType = _mimeTypeForPath($fileReal);
	$response->code(RC_OK);
	$response->content_type($contentType);
	$response->content_length($size);

	if ($method eq 'HEAD') {
		my $empty = '';
		Slim::Web::HTTP::addHTTPResponse($httpClient, $response, \$empty, 1, 0);
		return;
	}

	open(my $fh, '<:raw', $fileReal) or do {
		$log->warn("Failed to open static asset $fileReal: $!");
		_sendTextError($httpClient, $response, RC_NOT_FOUND, 'Not Found');
		return;
	};

	local $/;
	my $bytes = <$fh>;
	close($fh);
	$bytes = '' unless defined $bytes;

	$response->content_length(length($bytes));
	Slim::Web::HTTP::addHTTPResponse($httpClient, $response, \$bytes, 1, 0);
}

sub _etagMatches {
	my ($ifNoneMatch, $etag) = @_;
	return 0 unless defined $ifNoneMatch && length $ifNoneMatch;
	return 1 if $ifNoneMatch =~ /^\s*\*\s*$/;

	# RFC 7232 weak comparison across comma-separated entity-tags (handles W/"..." from proxies/CDNs)
	(my $normTarget = defined $etag ? $etag : '') =~ s/^\s*(?:W\/)?//i;
	$normTarget =~ s/\s+$//;
	return 0 unless length $normTarget;

	for my $token (split /,/, $ifNoneMatch) {
		$token =~ s/^\s+|\s+$//g;
		return 1 if $token eq '*';
		(my $normToken = $token) =~ s/^(?:W\/)//i;
		return 1 if $normToken eq $normTarget;
	}
	return 0;
}

sub _isWithinDirectory {
	my ($rootPath, $filePath) = @_;

	my $normRoot = $rootPath;
	my $normFile = $filePath;
	$normRoot =~ s{\\}{/}g;
	$normFile =~ s{\\}{/}g;
	$normRoot =~ s{/+$}{};

	if ($^O eq 'MSWin32') {
		$normRoot = lc($normRoot);
		$normFile = lc($normFile);
	}

	return index($normFile, "$normRoot/") == 0;
}

sub _mimeTypeForPath {
	my ($filePath) = @_;
	if ($filePath =~ m{\.([a-zA-Z0-9]+)$}) {
		my $ext = lc($1);
		return $MIME_TYPES{$ext} if exists $MIME_TYPES{$ext};
	}
	return 'application/octet-stream';
}

sub _sendTextError {
	my ($httpClient, $response, $code, $message) = @_;
	my $body = "$message\n";
	$response->code($code);
	$response->content_type('text/plain; charset=utf-8');
	$response->content_length(length($body));
	Slim::Web::HTTP::addHTTPResponse($httpClient, $response, \$body, 1, 0);
}

1;
