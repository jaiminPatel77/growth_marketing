/**
 * Growth Marketing Agency — Google Apps Script Web App Backend
 *
 * Host Project:
 *   Create inside "GMS – Website Enquiries" spreadsheet via Extensions > Apps Script.
 *   Rename project to: GMS Website Backend
 *
 * Spreadsheets:
 *   1) Enquiries (Private): 1KjU0L6FFW6Hp_frSbOYsAjTdsYJfV0KWponN1uaKkrk | Tab: Enquiries
 *   2) Blogs:               1YcCk8-NP88FAtNOaFKJZqWai5YKe7YkHxzBUwSJ89AA | Tab: Blogs
 *
 * Architecture:
 *   - Uses HtmlService iframe bridge (Bridge.html) + google.script.run + window.postMessage
 *     to avoid browser CORS failures on cross-origin POST requests to ContentService /exec.
 *   - Exposes ONLY two runtime operations to Bridge.html:
 *       1. submitWebsiteEnquiry(payload)
 *       2. getPublishedBlogs()
 *   - All internal helpers end with an underscore (_) so google.script.run cannot invoke them.
 *   - Never returns private Enquiries rows to any web caller.
 */

var CONFIG = {
  ENQUIRIES_SPREADSHEET_ID: '1KjU0L6FFW6Hp_frSbOYsAjTdsYJfV0KWponN1uaKkrk',
  ENQUIRIES_TAB_NAME: 'Enquiries',
  BLOGS_SPREADSHEET_ID: '1YcCk8-NP88FAtNOaFKJZqWai5YKe7YkHxzBUwSJ89AA',
  BLOGS_TAB_NAME: 'Blogs',
  TIMEZONE: 'Asia/Kolkata',
  DEFAULT_ALLOWED_ORIGINS: [
    'https://growthmarketingservice.com',
    'https://www.growthmarketingservice.com',
    'http://localhost:4200',
  ],
  ALLOWED_SERVICES: [
    'Social Media Marketing',
    'Meta Ads',
    'Video & Reels Production',
    'Creative Design',
    'Company Website Development',
    'Not sure yet',
  ],
  ENQUIRIES_HEADERS: [
    'EnquiryID',
    'SubmittedAt',
    'Name',
    'Phone',
    'Email',
    'Business',
    'Service',
    'Message',
    'SourcePage',
    'Status',
  ],
  BLOGS_HEADERS: [
    'ID',
    'Slug',
    'Title',
    'Excerpt',
    'Content',
    'Category',
    'ImageURL',
    'ImageAlt',
    'Author',
    'PublishedAt',
    'Status',
    'Featured',
    'SEODescription',
  ],
  LIMITS: {
    NAME_MIN: 2,
    NAME_MAX: 100,
    EMAIL_MAX: 150,
    BUSINESS_MAX: 100,
    SERVICE_MAX: 80,
    MESSAGE_MAX: 1000,
    SOURCE_PAGE_MAX: 300,
    PHONE_THROTTLE_WINDOW_SEC: 600,
    MAX_PER_PHONE_WINDOW: 3,
    PHONE_COOLDOWN_SEC: 45,
    GLOBAL_BURST_WINDOW_SEC: 60,
    MAX_GLOBAL_PER_MIN: 60,
  },
};

/**
 * Web App HTTP GET entrypoint.
 * - `?mode=seo-feed` returns read-only JSON of Published blog posts for build-time
 *   sitemap generation & static prerendering (never returns Drafts or Enquiries).
 * - Otherwise renders Bridge.html ONLY when both `origin` (in allowlist) and `bridgeToken` are valid.
 * - Direct browser visits or unauthorized origins receive a minimal status page without X-Frame allowall.
 */
function doGet(e) {
  var params = e && e.parameter ? e.parameter : {};

  if (String(params.mode || '').trim() === 'seo-feed') {
    var feedPayload = getPublishedBlogs();
    return ContentService.createTextOutput(JSON.stringify(feedPayload)).setMimeType(
      ContentService.MimeType.JSON,
    );
  }

  var rawOrigin = String(params.origin || '').trim();
  var bridgeToken = String(params.bridgeToken || '').trim();

  var matchedOrigin = matchAllowedOrigin_(rawOrigin);
  var validToken = /^[a-zA-Z0-9_-]{16,64}$/.test(bridgeToken);

  if (!matchedOrigin || !validToken) {
    return HtmlService.createHtmlOutput(
      '<!doctype html><html><head><meta charset="utf-8"><title>GMS Backend</title></head>' +
        '<body style="font-family:Arial,sans-serif;padding:24px;color:#062e3b;">' +
        '<h2>GMS Website Backend</h2>' +
        '<p>This service is active. Bridge embedding is restricted to authorized website origins.</p>' +
        '</body></html>',
    ).setTitle('GMS Website Backend');
  }

  var template = HtmlService.createTemplateFromFile('Bridge');
  template.allowedOrigin = matchedOrigin;
  template.bridgeToken = bridgeToken;

  return template
    .evaluate()
    .setTitle('GMS Website Bridge')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

/**
 * Public bridge method: Validates and writes a new enquiry to the private Enquiries sheet.
 * Never returns existing enquiries.
 *
 * @param {Object} payload
 * @return {Object} { ok, enquiryId?, submittedAt?, message?, duplicate?, code?, error? }
 */
function submitWebsiteEnquiry(payload) {
  try {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      return errorResult_('INVALID_PAYLOAD', 'Invalid enquiry payload.');
    }

    // 1. Honeypot spam check (hidden field must remain empty)
    var honeypot = normalizeText_(payload.honeypot, 100);
    if (honeypot.length > 0) {
      return errorResult_('SPAM_REJECTED', 'Unable to process this submission.');
    }

    // 2. Request ID validation (used for idempotency / duplicate-click protection)
    var requestId = String(payload.requestId || '').trim();
    if (!/^[a-zA-Z0-9_-]{8,64}$/.test(requestId)) {
      return errorResult_('INVALID_REQUEST_ID', 'Missing or invalid submission identifier.');
    }

    var cache = CacheService.getScriptCache();
    var cachedSubmission = cache.get('gms_req_' + requestId);
    if (cachedSubmission) {
      try {
        var parsedCache = JSON.parse(cachedSubmission);
        return {
          ok: true,
          duplicate: true,
          enquiryId: parsedCache.enquiryId,
          submittedAt: parsedCache.submittedAt,
          message: 'Your enquiry has already been recorded.',
        };
      } catch (ignoreCacheErr) {
        return errorResult_('DUPLICATE_REQUEST', 'This enquiry was already submitted.');
      }
    }

    // 3. Validate & normalize input fields
    var name = normalizeText_(payload.name, CONFIG.LIMITS.NAME_MAX);
    if (name.length < CONFIG.LIMITS.NAME_MIN) {
      return errorResult_('VALIDATION_ERROR', 'Please enter your name (at least 2 characters).');
    }

    var phoneResult = normalizeIndianPhone_(payload.phone);
    if (!phoneResult.ok) {
      return errorResult_('VALIDATION_ERROR', phoneResult.error);
    }

    var email = normalizeText_(payload.email, CONFIG.LIMITS.EMAIL_MAX);
    if (email.length > 0 && !isValidEmail_(email)) {
      return errorResult_('VALIDATION_ERROR', 'Please enter a valid email address.');
    }

    var business = normalizeText_(payload.business, CONFIG.LIMITS.BUSINESS_MAX);
    var service = normalizeText_(payload.service, CONFIG.LIMITS.SERVICE_MAX);
    if (service.length > 0 && CONFIG.ALLOWED_SERVICES.indexOf(service) === -1) {
      return errorResult_('VALIDATION_ERROR', 'Please select a valid service option.');
    }

    var message = normalizeMultilineText_(payload.message, CONFIG.LIMITS.MESSAGE_MAX);
    var sourcePage = normalizeSourcePage_(payload.sourcePage);

    // 4. Abuse & rate-limit controls (Apps Script does not expose trustworthy client IPs,
    //    so throttling uses normalized phone + global burst protection via CacheService).
    var throttleCheck = checkAndRecordThrottle_(cache, phoneResult.digits10);
    if (!throttleCheck.ok) {
      return errorResult_('RATE_LIMITED', throttleCheck.error);
    }

    // 5. Acquire script lock to protect concurrent writes
    var lock = LockService.getScriptLock();
    var lockAcquired = lock.tryLock(15000);
    if (!lockAcquired) {
      return errorResult_(
        'SERVER_BUSY',
        'The server is busy right now. Please try again in a few seconds.',
      );
    }

    try {
      // Re-check idempotency inside lock in case two identical requests raced
      var raceCheck = cache.get('gms_req_' + requestId);
      if (raceCheck) {
        var raceParsed = JSON.parse(raceCheck);
        return {
          ok: true,
          duplicate: true,
          enquiryId: raceParsed.enquiryId,
          submittedAt: raceParsed.submittedAt,
          message: 'Your enquiry has already been recorded.',
        };
      }

      var spreadsheetId = getConfigValue_(
        'ENQUIRIES_SPREADSHEET_ID',
        CONFIG.ENQUIRIES_SPREADSHEET_ID,
      );
      var tabName = getConfigValue_('ENQUIRIES_TAB_NAME', CONFIG.ENQUIRIES_TAB_NAME);
      var ss = SpreadsheetApp.openById(spreadsheetId);
      var sheet = ss.getSheetByName(tabName);

      if (!sheet) {
        return errorResult_('SHEET_NOT_FOUND', 'Enquiries tab "' + tabName + '" was not found.');
      }

      var headerMap = ensureHeadersAndMap_(sheet, CONFIG.ENQUIRIES_HEADERS);

      var now = new Date();
      var enquiryId = generateEnquiryId_(now);
      var submittedAt = Utilities.formatDate(now, CONFIG.TIMEZONE, 'yyyy-MM-dd HH:mm:ss') + ' IST';

      var rowRecord = {
        enquiryid: enquiryId,
        submittedat: submittedAt,
        name: escapeSpreadsheetFormula_(name),
        phone: escapeSpreadsheetFormula_(phoneResult.formatted),
        email: escapeSpreadsheetFormula_(email),
        business: escapeSpreadsheetFormula_(business),
        service: escapeSpreadsheetFormula_(service),
        message: escapeSpreadsheetFormula_(message),
        sourcepage: escapeSpreadsheetFormula_(sourcePage),
        status: 'New',
      };

      var totalColumns = Math.max(sheet.getLastColumn(), CONFIG.ENQUIRIES_HEADERS.length);
      var rowValues = new Array(totalColumns);
      var numberFormats = new Array(totalColumns);
      for (var c = 0; c < totalColumns; c++) {
        rowValues[c] = '';
        numberFormats[c] = '@';
      }

      Object.keys(rowRecord).forEach(function (key) {
        var colIdx = headerMap[key];
        if (typeof colIdx === 'number' && colIdx >= 0 && colIdx < totalColumns) {
          rowValues[colIdx] = rowRecord[key];
        }
      });

      var nextRow = Math.max(sheet.getLastRow() + 1, 2);
      var targetRange = sheet.getRange(nextRow, 1, 1, totalColumns);
      targetRange.setNumberFormats([numberFormats]);
      targetRange.setValues([rowValues]);
      SpreadsheetApp.flush();

      cache.put(
        'gms_req_' + requestId,
        JSON.stringify({ enquiryId: enquiryId, submittedAt: submittedAt }),
        600,
      );

      return {
        ok: true,
        enquiryId: enquiryId,
        submittedAt: submittedAt,
        message: 'Thank you! Your enquiry has been saved.',
      };
    } finally {
      lock.releaseLock();
    }
  } catch (err) {
    console.error('submitWebsiteEnquiry error:', err);
    return errorResult_(
      'WRITE_FAILED',
      'Unable to save your enquiry right now. Please try again shortly.',
    );
  }
}

/**
 * Public bridge method: Reads ONLY published blog articles from the Blogs sheet.
 * Draft or non-Published rows are never returned.
 *
 * @return {Object} { ok, posts?, fetchedAt?, code?, error? }
 */
function getPublishedBlogs() {
  try {
    var spreadsheetId = getConfigValue_('BLOGS_SPREADSHEET_ID', CONFIG.BLOGS_SPREADSHEET_ID);
    var tabName = getConfigValue_('BLOGS_TAB_NAME', CONFIG.BLOGS_TAB_NAME);
    var ss = SpreadsheetApp.openById(spreadsheetId);
    var sheet = ss.getSheetByName(tabName);

    if (!sheet) {
      return errorResult_('SHEET_NOT_FOUND', 'Blogs tab "' + tabName + '" was not found.');
    }

    var lastRow = sheet.getLastRow();
    var lastCol = sheet.getLastColumn();
    var fetchedAt = Utilities.formatDate(new Date(), CONFIG.TIMEZONE, "yyyy-MM-dd'T'HH:mm:ssXXX");

    if (lastRow <= 1 || lastCol === 0) {
      return {
        ok: true,
        posts: [],
        fetchedAt: fetchedAt,
      };
    }

    var values = sheet.getRange(1, 1, lastRow, lastCol).getValues();
    var headerRow = values[0];
    var headerMap = buildHeaderMap_(headerRow);

    if (typeof headerMap['title'] !== 'number' || typeof headerMap['status'] !== 'number') {
      return errorResult_(
        'INVALID_SCHEMA',
        'Blogs sheet is missing required header columns (Title, Status).',
      );
    }

    var posts = [];
    for (var r = 1; r < values.length; r++) {
      var row = values[r];
      var rawStatus = String(getCellByHeader_(row, headerMap, 'status') || '')
        .trim()
        .toLowerCase();
      if (rawStatus !== 'published') {
        continue;
      }

      var title = String(getCellByHeader_(row, headerMap, 'title') || '').trim();
      if (!title) {
        continue;
      }

      var rawId = String(getCellByHeader_(row, headerMap, 'id') || '').trim();
      var rawSlug = String(getCellByHeader_(row, headerMap, 'slug') || '').trim();
      var slug = sanitizeSlug_(rawSlug || rawId || title, r);
      var id = rawId || slug;

      var excerpt = String(getCellByHeader_(row, headerMap, 'excerpt') || '').trim();
      var content = String(getCellByHeader_(row, headerMap, 'content') || '').trim();
      var category =
        String(getCellByHeader_(row, headerMap, 'category') || '').trim() || 'Marketing';
      var imageUrl = sanitizePublicUrl_(getCellByHeader_(row, headerMap, 'imageurl'));
      var imageAlt = String(getCellByHeader_(row, headerMap, 'imagealt') || '').trim() || title;
      var author =
        String(getCellByHeader_(row, headerMap, 'author') || '').trim() || 'Growth Marketing Team';
      var publishedAt = formatSheetDate_(getCellByHeader_(row, headerMap, 'publishedat'));
      var featured = parseBooleanFlag_(getCellByHeader_(row, headerMap, 'featured'));
      var seoDescription =
        String(getCellByHeader_(row, headerMap, 'seodescription') || '').trim() || excerpt;

      posts.push({
        id: id,
        slug: slug,
        title: title,
        excerpt: excerpt,
        content: content,
        category: category,
        imageUrl: imageUrl,
        imageAlt: imageAlt,
        author: author,
        publishedAt: publishedAt,
        status: 'Published',
        featured: featured,
        seoDescription: seoDescription,
      });
    }

    return {
      ok: true,
      posts: posts,
      fetchedAt: fetchedAt,
    };
  } catch (err) {
    console.error('getPublishedBlogs error:', err);
    return errorResult_('READ_FAILED', 'Unable to load published blog articles right now.');
  }
}

/**
 * Editor setup helper: Run once from the Apps Script Editor to create exact headers
 * on empty Enquiries and Blogs sheets and grant Google authorization.
 * Does not expose private enquiry rows.
 */
function setupSheets() {
  var enquiriesSs = SpreadsheetApp.openById(
    getConfigValue_('ENQUIRIES_SPREADSHEET_ID', CONFIG.ENQUIRIES_SPREADSHEET_ID),
  );
  var enquiriesSheet = enquiriesSs.getSheetByName(
    getConfigValue_('ENQUIRIES_TAB_NAME', CONFIG.ENQUIRIES_TAB_NAME),
  );
  if (!enquiriesSheet) {
    throw new Error('Missing tab "' + CONFIG.ENQUIRIES_TAB_NAME + '" in Enquiries spreadsheet.');
  }
  ensureHeadersAndMap_(enquiriesSheet, CONFIG.ENQUIRIES_HEADERS);

  var blogsSs = SpreadsheetApp.openById(
    getConfigValue_('BLOGS_SPREADSHEET_ID', CONFIG.BLOGS_SPREADSHEET_ID),
  );
  var blogsSheet = blogsSs.getSheetByName(getConfigValue_('BLOGS_TAB_NAME', CONFIG.BLOGS_TAB_NAME));
  if (!blogsSheet) {
    throw new Error('Missing tab "' + CONFIG.BLOGS_TAB_NAME + '" in Blogs spreadsheet.');
  }
  if (blogsSheet.getLastRow() <= 1) {
    // Clear any stale template validations (e.g. old Status dropdown on column J) on an empty Blogs tab
    var colsToClear = Math.max(blogsSheet.getLastColumn(), CONFIG.BLOGS_HEADERS.length);
    blogsSheet.getRange(1, 1, blogsSheet.getMaxRows(), colsToClear).clearDataValidations();
  }
  ensureHeadersAndMap_(blogsSheet, CONFIG.BLOGS_HEADERS);

  // Add a helpful Published/Draft dropdown to Status column (Column K, row 2+) without blocking case variations
  if (blogsSheet.getMaxRows() > 1) {
    var statusRule = SpreadsheetApp.newDataValidation()
      .requireValueInList(['Published', 'Draft'], true)
      .setAllowInvalid(true)
      .build();
    blogsSheet.getRange(2, 11, blogsSheet.getMaxRows() - 1, 1).setDataValidation(statusRule);
  }

  Logger.log('Both Enquiries and Blogs sheets have verified header rows.');
  return { ok: true, message: 'Setup completed successfully.' };
}

/**
 * Editor verification helper: Run from Apps Script Editor after setupSheets()
 * to verify access, header mapping, validation logic, and blog filtering.
 * Never returns private enquiry rows.
 */
function verifySetup() {
  var enquiriesSs = SpreadsheetApp.openById(
    getConfigValue_('ENQUIRIES_SPREADSHEET_ID', CONFIG.ENQUIRIES_SPREADSHEET_ID),
  );
  var enquiriesSheet = enquiriesSs.getSheetByName(
    getConfigValue_('ENQUIRIES_TAB_NAME', CONFIG.ENQUIRIES_TAB_NAME),
  );
  if (!enquiriesSheet) {
    throw new Error('Enquiries tab not found.');
  }

  var blogsResult = getPublishedBlogs();
  if (!blogsResult.ok) {
    throw new Error('Blogs verification failed: ' + blogsResult.error);
  }

  var phoneValid = normalizeIndianPhone_('+91 98765 43210');
  var phoneInvalid = normalizeIndianPhone_('12345');
  if (!phoneValid.ok || phoneInvalid.ok) {
    throw new Error('Phone normalization self-check failed.');
  }

  var formulaTest = escapeSpreadsheetFormula_('=HYPERLINK("http://evil.example","Click")');
  if (formulaTest.charAt(0) !== "'") {
    throw new Error('Formula injection protection self-check failed.');
  }

  var summary = {
    ok: true,
    enquiriesTabReady: true,
    blogsTabReady: true,
    publishedBlogCount: blogsResult.posts.length,
    allowedOrigins: getAllowedOrigins_(),
  };
  Logger.log(JSON.stringify(summary));
  return summary;
}

/* ========================= Internal Helpers (Private to GAS) ========================= */

function getConfigValue_(propertyKey, fallbackValue) {
  try {
    var props = PropertiesService.getScriptProperties();
    var prop = props.getProperty(propertyKey);
    if (prop && String(prop).trim()) {
      return String(prop).trim();
    }
  } catch (ignorePropErr) {
    // Fallback to constant
  }
  return fallbackValue;
}

function getAllowedOrigins_() {
  var rawProp = getConfigValue_('ALLOWED_ORIGINS', '');
  if (!rawProp) {
    return CONFIG.DEFAULT_ALLOWED_ORIGINS.slice();
  }
  return rawProp
    .split(',')
    .map(function (item) {
      return normalizeOrigin_(item);
    })
    .filter(function (item) {
      return Boolean(item);
    });
}

function normalizeOrigin_(origin) {
  var value = String(origin || '')
    .trim()
    .replace(/\/+$/, '');
  if (!/^https?:\/\/[a-z0-9.-]+(:\d{1,5})?$/i.test(value)) {
    return '';
  }
  return value.toLowerCase();
}

function matchAllowedOrigin_(rawOrigin) {
  var normalized = normalizeOrigin_(rawOrigin);
  if (!normalized) {
    return '';
  }
  var allowed = getAllowedOrigins_();
  for (var i = 0; i < allowed.length; i++) {
    if (normalizeOrigin_(allowed[i]) === normalized) {
      return normalized;
    }
  }
  return '';
}

function ensureHeadersAndMap_(sheet, expectedHeaders) {
  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();

  if (lastRow === 0 || lastCol === 0) {
    var emptyHeaderRange = sheet.getRange(1, 1, 1, expectedHeaders.length);
    emptyHeaderRange.clearDataValidations();
    emptyHeaderRange.setValues([expectedHeaders]);
    emptyHeaderRange.setFontWeight('bold');
    sheet.setFrozenRows(1);
    return buildHeaderMap_(expectedHeaders);
  }

  var headerRow = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  var isFirstRowBlank = headerRow.every(function (cell) {
    return String(cell || '').trim() === '';
  });

  if (isFirstRowBlank) {
    var blankHeaderRange = sheet.getRange(1, 1, 1, expectedHeaders.length);
    blankHeaderRange.clearDataValidations();
    blankHeaderRange.setValues([expectedHeaders]);
    blankHeaderRange.setFontWeight('bold');
    sheet.setFrozenRows(1);
    return buildHeaderMap_(expectedHeaders);
  }

  return buildHeaderMap_(headerRow);
}

function buildHeaderMap_(headerRow) {
  var map = {};
  for (var i = 0; i < headerRow.length; i++) {
    var key = String(headerRow[i] || '')
      .trim()
      .toLowerCase()
      .replace(/\s+/g, '');
    if (key && typeof map[key] !== 'number') {
      map[key] = i;
    }
  }
  return map;
}

function getCellByHeader_(row, headerMap, headerKey) {
  var idx = headerMap[headerKey];
  if (typeof idx !== 'number' || idx < 0 || idx >= row.length) {
    return '';
  }
  return row[idx];
}

function normalizeText_(value, maxLength) {
  if (value === null || value === undefined) {
    return '';
  }
  var text = String(value)
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
  if (text.length > maxLength) {
    return text.slice(0, maxLength).trim();
  }
  return text;
}

function normalizeMultilineText_(value, maxLength) {
  if (value === null || value === undefined) {
    return '';
  }
  var text = String(value).replace(/\r\n/g, '\n').trim();
  if (text.length > maxLength) {
    return text.slice(0, maxLength).trim();
  }
  return text;
}

function normalizeSourcePage_(value) {
  var text = normalizeText_(value, CONFIG.LIMITS.SOURCE_PAGE_MAX);
  if (!text) {
    return '';
  }
  if (/^https?:\/\//i.test(text) || text.charAt(0) === '/') {
    return text;
  }
  return '';
}

function normalizeIndianPhone_(rawPhone) {
  if (rawPhone === null || rawPhone === undefined) {
    return { ok: false, error: 'Please enter a valid 10-digit Indian mobile number.' };
  }
  var cleaned = String(rawPhone)
    .trim()
    .replace(/[\s().-]+/g, '');
  if (!cleaned) {
    return { ok: false, error: 'Please enter your phone number.' };
  }

  var digits = cleaned;
  if (digits.indexOf('+91') === 0) {
    digits = digits.slice(3);
  } else if (digits.indexOf('91') === 0 && digits.length === 12) {
    digits = digits.slice(2);
  } else if (digits.indexOf('0') === 0 && digits.length === 11) {
    digits = digits.slice(1);
  }

  if (!/^[6-9]\d{9}$/.test(digits)) {
    return {
      ok: false,
      error: 'Please enter a valid 10-digit Indian mobile number (with optional +91).',
    };
  }

  return {
    ok: true,
    digits10: digits,
    formatted: '+91 ' + digits.slice(0, 5) + ' ' + digits.slice(5),
  };
}

function isValidEmail_(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
}

function escapeSpreadsheetFormula_(value) {
  var str = String(value || '');
  if (!str) {
    return '';
  }
  if (/^[=+\-@\t\r]/.test(str)) {
    return "'" + str;
  }
  return str;
}

function checkAndRecordThrottle_(cache, digits10) {
  // Global burst check
  var globalKey = 'gms_global_burst';
  var globalCount = Number(cache.get(globalKey) || '0');
  if (globalCount >= CONFIG.LIMITS.MAX_GLOBAL_PER_MIN) {
    return {
      ok: false,
      error: 'High traffic right now. Please try again in a minute.',
    };
  }

  // Per-phone short cooldown + window cap
  var cooldownKey = 'gms_cd_' + digits10;
  if (cache.get(cooldownKey)) {
    return {
      ok: false,
      error: 'Please wait a moment before submitting another enquiry with this number.',
    };
  }

  var windowKey = 'gms_win_' + digits10;
  var phoneCount = Number(cache.get(windowKey) || '0');
  if (phoneCount >= CONFIG.LIMITS.MAX_PER_PHONE_WINDOW) {
    return {
      ok: false,
      error: 'Too many enquiries submitted with this phone number. Please try again later.',
    };
  }

  cache.put(globalKey, String(globalCount + 1), CONFIG.LIMITS.GLOBAL_BURST_WINDOW_SEC);
  cache.put(cooldownKey, '1', CONFIG.LIMITS.PHONE_COOLDOWN_SEC);
  cache.put(windowKey, String(phoneCount + 1), CONFIG.LIMITS.PHONE_THROTTLE_WINDOW_SEC);

  return { ok: true };
}

function generateEnquiryId_(dateObj) {
  var datePart = Utilities.formatDate(dateObj, CONFIG.TIMEZONE, 'yyyyMMdd');
  var randPart = Utilities.getUuid().replace(/-/g, '').slice(0, 6).toUpperCase();
  return 'GMS-' + datePart + '-' + randPart;
}

function sanitizeSlug_(raw, rowIndex) {
  var slug = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || 'article-' + rowIndex;
}

function sanitizePublicUrl_(rawUrl) {
  var url = String(rawUrl || '').trim();
  if (!url) {
    return '';
  }
  if (/^https:\/\//i.test(url)) {
    return url;
  }
  return '';
}

function formatSheetDate_(cellValue) {
  if (!cellValue) {
    return '';
  }
  if (
    Object.prototype.toString.call(cellValue) === '[object Date]' &&
    !isNaN(cellValue.getTime())
  ) {
    return Utilities.formatDate(cellValue, CONFIG.TIMEZONE, 'yyyy-MM-dd');
  }
  return String(cellValue).trim();
}

function parseBooleanFlag_(cellValue) {
  if (typeof cellValue === 'boolean') {
    return cellValue;
  }
  if (typeof cellValue === 'number') {
    return cellValue === 1;
  }
  var normalized = String(cellValue || '')
    .trim()
    .toLowerCase();
  return normalized === 'true' || normalized === 'yes' || normalized === '1';
}

function errorResult_(code, message) {
  return {
    ok: false,
    code: code,
    error: message,
  };
}
