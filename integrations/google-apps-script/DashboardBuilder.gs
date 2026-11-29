/**
 * Growth Marketing Agency — Google Sheets Executive Dashboard & CMS Styler
 *
 * Add this as a second script file ("DashboardBuilder.gs") inside your existing
 * "GMS Website Backend" Apps Script project.
 *
 * SAFETY GUARANTEE:
 *   - Does NOT modify Code.gs or Bridge.html.
 *   - Does NOT rename the "Enquiries" or "Blogs" tabs.
 *   - Does NOT move, merge, or rename Row 1 headers on "Enquiries" or "Blogs".
 *   - Builds separate "Dashboard" tabs and cleanly styles data rows while
 *     keeping 100% compatibility with your live website integration.
 *
 * HOW TO RUN:
 *   1. Open Apps Script Editor -> select "buildEnquiriesDashboard" -> click Run.
 *   2. (Optional) Select "buildBlogsDashboard" -> click Run.
 */

var DASHBOARD_THEME = {
  NAVY: '#062E3B',
  NAVY_LIGHT: '#0C4354',
  ORANGE: '#FA701B',
  TEAL: '#0E7689',
  CANVAS_BG: '#F1F5F9',
  CARD_BG: '#FFFFFF',
  CARD_BORDER: '#E2E8F0',
  TEXT_DARK: '#0F172A',
  TEXT_MUTED: '#64748B',
  CREAM: '#FFF8F3',
  FONT: 'Plus Jakarta Sans'
};

/**
 * Styles the "Enquiries" tab cleanly and builds an executive CRM "Dashboard" tab
 * inside the Enquiries spreadsheet.
 */
function buildEnquiriesDashboard() {
  var ss = SpreadsheetApp.openById(
    getConfigValue_('ENQUIRIES_SPREADSHEET_ID', CONFIG.ENQUIRIES_SPREADSHEET_ID)
  );
  var dataSheetName = getConfigValue_('ENQUIRIES_TAB_NAME', CONFIG.ENQUIRIES_TAB_NAME);
  var dataSheet = ss.getSheetByName(dataSheetName);
  if (!dataSheet) {
    throw new Error('Enquiries tab "' + dataSheetName + '" not found.');
  }

  ensureHeadersAndMap_(dataSheet, CONFIG.ENQUIRIES_HEADERS);
  styleEnquiriesDataSheet_(dataSheet);

  var dash = recreateDashboardSheet_(ss, 'Dashboard');
  ss.setActiveSheet(dash);
  ss.moveActiveSheet(1);

  setupDashboardCanvas_(dash, 30, 16, 4);

  // Hidden calculation area (Columns AA:AF = cols 27..32)
  populateEnquiriesMetrics_(dash, dataSheetName);
  dash.hideColumns(27, 6);

  // Left Navy Sidebar (Cols A:C, Rows 1:30)
  buildSidebar_(
    dash,
    'GROWTH MARKETING',
    'Enquiries & Lead CRM',
    '="Live summary: " & COUNTA(' + dataSheetName + '!A2:A) & " total enquiries received, with " & COUNTIF(' + dataSheetName + '!J2:J,"New") & " new leads awaiting follow-up."',
    'Filter by Service',
    ['All Services'].concat(CONFIG.ALLOWED_SERVICES),
    'All Services',
    'Filter by Status',
    ['All', 'New', 'Contacted', 'Qualified', 'Proposal Sent', 'Won', 'Closed'],
    'All',
    ss.getUrl() + '#gid=' + dataSheet.getSheetId(),
    'Open Raw Enquiries Tab'
  );

  // Top 4 KPI Cards (Rows 2:5)
  buildKpiCard_(
    dash, 2, 5,
    'TOTAL ENQUIRIES',
    '=COUNTA(' + dataSheetName + '!A2:A)',
    '="Last 7 days: +" & COUNTIFS(' + dataSheetName + '!B2:B, ">=" & TEXT(TODAY()-7,"yyyy-MM-dd"))',
    '=SPARKLINE(AB2:AB15, {"charttype","column";"color","' + DASHBOARD_THEME.TEAL + '";"highcolor","' + DASHBOARD_THEME.ORANGE + '"})',
    DASHBOARD_THEME.NAVY
  );

  buildKpiCard_(
    dash, 2, 8,
    'NEW LEADS',
    '=COUNTIF(' + dataSheetName + '!J2:J, "New")',
    '=IF(COUNTA(' + dataSheetName + '!A2:A)=0, "0% of total", TEXT(COUNTIF(' + dataSheetName + '!J2:J,"New")/COUNTA(' + dataSheetName + '!A2:A),"0%") & " awaiting call")',
    '=SPARKLINE(COUNTIF(' + dataSheetName + '!J2:J,"New"), {"charttype","bar";"max",MAX(1,COUNTA(' + dataSheetName + '!A2:A));"color1","' + DASHBOARD_THEME.ORANGE + '"})',
    DASHBOARD_THEME.ORANGE
  );

  buildKpiCard_(
    dash, 2, 11,
    'ACTIVE PIPELINE',
    '=COUNTIF(' + dataSheetName + '!J2:J,"Contacted")+COUNTIF(' + dataSheetName + '!J2:J,"Qualified")+COUNTIF(' + dataSheetName + '!J2:J,"Proposal Sent")',
    '="Contacted, Qualified & Proposal"',
    '=SPARKLINE(COUNTIF(' + dataSheetName + '!J2:J,"Contacted")+COUNTIF(' + dataSheetName + '!J2:J,"Qualified")+COUNTIF(' + dataSheetName + '!J2:J,"Proposal Sent"), {"charttype","bar";"max",MAX(1,COUNTA(' + dataSheetName + '!A2:A));"color1","' + DASHBOARD_THEME.TEAL + '"})',
    DASHBOARD_THEME.TEAL
  );

  buildKpiCard_(
    dash, 2, 14,
    'WON CONVERSION',
    '=IF(COUNTA(' + dataSheetName + '!A2:A)=0, 0, COUNTIF(' + dataSheetName + '!J2:J,"Won")/COUNTA(' + dataSheetName + '!A2:A))',
    '=COUNTIF(' + dataSheetName + '!J2:J,"Won") & " deals won overall"',
    '=SPARKLINE(COUNTIF(' + dataSheetName + '!J2:J,"Won"), {"charttype","bar";"max",MAX(1,COUNTA(' + dataSheetName + '!A2:A));"color1","#16A34A"})',
    '#16A34A',
    '0.0%'
  );

  // Middle Left Card (E7:I15): Lead Pipeline Funnel
  styleCardFrame_(dash, 7, 5, 9, 5, DASHBOARD_THEME.NAVY);
  dash.getRange(7, 5, 1, 5).merge()
    .setValue('  LEAD PIPELINE STAGES')
    .setFontWeight('bold').setFontSize(10).setFontColor(DASHBOARD_THEME.NAVY)
    .setVerticalAlignment('middle');

  var funnelHeaders = ['Stage', 'Leads', 'Share', 'Progress', ''];
  dash.getRange(8, 5, 1, 5).setValues([funnelHeaders])
    .setFontWeight('bold').setFontSize(9).setFontColor(DASHBOARD_THEME.TEXT_MUTED)
    .setBackground('#F8FAFC').setVerticalAlignment('middle');
  dash.getRange(8, 8, 1, 2).merge();

  for (var s = 0; s < 6; s++) {
    var r = 9 + s;
    var helperRow = 2 + s;
    dash.setRowHeight(r, 30);
    dash.getRange(r, 5).setFormula('=AC' + helperRow).setFontWeight('bold').setFontSize(10).setFontColor(DASHBOARD_THEME.TEXT_DARK);
    dash.getRange(r, 6).setFormula('=AD' + helperRow).setFontSize(10).setHorizontalAlignment('center').setFontWeight('bold');
    dash.getRange(r, 7).setFormula('=IF(COUNTA(' + dataSheetName + '!A2:A)=0, 0, AD' + helperRow + '/COUNTA(' + dataSheetName + '!A2:A))').setNumberFormat('0%').setFontSize(9).setFontColor(DASHBOARD_THEME.TEXT_MUTED).setHorizontalAlignment('center');
    dash.getRange(r, 8, 1, 2).merge()
      .setFormula('=SPARKLINE(AD' + helperRow + ', {"charttype","bar";"max",MAX(1,COUNTA(' + dataSheetName + '!A2:A));"color1","' + (s === 0 ? DASHBOARD_THEME.ORANGE : (s === 4 ? '#16A34A' : DASHBOARD_THEME.TEAL)) + '"})');
    dash.getRange(r, 5, 1, 5).setVerticalAlignment('middle')
      .setBorder(null, null, true, null, null, null, '#F1F5F9', SpreadsheetApp.BorderStyle.SOLID);
  }

  // Middle Right Card (K7:O15): Enquiries by Service Chart
  styleCardFrame_(dash, 7, 11, 9, 5, DASHBOARD_THEME.ORANGE);
  dash.getRange(7, 11, 1, 5).merge()
    .setValue('  ENQUIRIES BY SERVICE INTEREST')
    .setFontWeight('bold').setFontSize(10).setFontColor(DASHBOARD_THEME.NAVY)
    .setVerticalAlignment('middle');

  var serviceChart = dash.newChart()
    .setChartType(Charts.ChartType.BAR)
    .addRange(dash.getRange('AE2:AF7'))
    .setPosition(8, 11, 8, 6)
    .setOption('title', '')
    .setOption('legend', { position: 'none' })
    .setOption('colors', [DASHBOARD_THEME.ORANGE])
    .setOption('backgroundColor', DASHBOARD_THEME.CARD_BG)
    .setOption('hAxis', { minValue: 0, format: '0', textStyle: { color: DASHBOARD_THEME.TEXT_MUTED, fontSize: 10 } })
    .setOption('vAxis', { textStyle: { color: DASHBOARD_THEME.TEXT_DARK, fontSize: 10 } })
    .setOption('width', 480)
    .setOption('height', 215)
    .build();
  dash.insertChart(serviceChart);

  // Bottom Left Card (E17:I28): 14-Day Trend Area Chart
  styleCardFrame_(dash, 17, 5, 12, 5, DASHBOARD_THEME.TEAL);
  dash.getRange(17, 5, 1, 5).merge()
    .setValue('  14-DAY ENQUIRY VOLUME TREND')
    .setFontWeight('bold').setFontSize(10).setFontColor(DASHBOARD_THEME.NAVY)
    .setVerticalAlignment('middle');

  var trendChart = dash.newChart()
    .setChartType(Charts.ChartType.AREA)
    .addRange(dash.getRange('AA2:AB15'))
    .setPosition(18, 5, 8, 6)
    .setOption('title', '')
    .setOption('legend', { position: 'none' })
    .setOption('colors', [DASHBOARD_THEME.TEAL])
    .setOption('areaOpacity', 0.22)
    .setOption('lineWidth', 3)
    .setOption('pointSize', 4)
    .setOption('backgroundColor', DASHBOARD_THEME.CARD_BG)
    .setOption('hAxis', { format: 'dd MMM', textStyle: { color: DASHBOARD_THEME.TEXT_MUTED, fontSize: 9 } })
    .setOption('vAxis', { minValue: 0, format: '0', textStyle: { color: DASHBOARD_THEME.TEXT_MUTED, fontSize: 10 } })
    .setOption('width', 480)
    .setOption('height', 280)
    .build();
  dash.insertChart(trendChart);

  // Bottom Right Card (K17:O28): Live Filtered Recent Enquiries Feed
  styleCardFrame_(dash, 17, 11, 12, 5, DASHBOARD_THEME.NAVY);
  dash.getRange(17, 11, 1, 5).merge()
    .setValue('  RECENT ENQUIRIES (FILTERED BY SIDEBAR)')
    .setFontWeight('bold').setFontSize(10).setFontColor(DASHBOARD_THEME.NAVY)
    .setVerticalAlignment('middle');

  dash.getRange(18, 11, 1, 5).setValues([['Enquiry ID', 'Name', 'Phone', 'Service', 'Status']])
    .setFontWeight('bold').setFontSize(9).setFontColor(DASHBOARD_THEME.TEXT_MUTED)
    .setBackground('#F8FAFC').setVerticalAlignment('middle');

  var queryFormula =
    '=IFERROR(QUERY(' + dataSheetName + '!A2:J, ' +
    '"select A, C, D, G, J where A is not null" & ' +
    'IF(B15="All Services", "", " and G=\'" & B15 & "\'") & ' +
    'IF(B19="All", "", " and J=\'" & B19 & "\'") & ' +
    '" order by B desc limit 9", 0), "No matching enquiries found.")';
  dash.getRange(19, 11).setFormula(queryFormula);

  for (var er = 19; er <= 27; er++) {
    dash.setRowHeight(er, 28);
    dash.getRange(er, 11, 1, 5)
      .setFontSize(9.5)
      .setFontColor(DASHBOARD_THEME.TEXT_DARK)
      .setVerticalAlignment('middle')
      .setBorder(null, null, true, null, null, null, '#F1F5F9', SpreadsheetApp.BorderStyle.SOLID);
  }

  applyStatusPillRules_(dash, dash.getRange('O19:O27'));

  Logger.log('Enquiries Dashboard & CMS styling completed successfully.');
  return { ok: true, message: 'Enquiries Dashboard created successfully.' };
}

/**
 * Styles the "Blogs" tab cleanly (Notion-like look) and builds an executive
 * editorial "Dashboard" tab inside the Blogs spreadsheet.
 */
function buildBlogsDashboard() {
  var ss = SpreadsheetApp.openById(
    getConfigValue_('BLOGS_SPREADSHEET_ID', CONFIG.BLOGS_SPREADSHEET_ID)
  );
  var dataSheetName = getConfigValue_('BLOGS_TAB_NAME', CONFIG.BLOGS_TAB_NAME);
  var dataSheet = ss.getSheetByName(dataSheetName);
  if (!dataSheet) {
    throw new Error('Blogs tab "' + dataSheetName + '" not found.');
  }

  ensureHeadersAndMap_(dataSheet, CONFIG.BLOGS_HEADERS);
  styleBlogsDataSheet_(dataSheet);

  var dash = recreateDashboardSheet_(ss, 'Dashboard');
  ss.setActiveSheet(dash);
  ss.moveActiveSheet(1);

  setupDashboardCanvas_(dash, 28, 16, 4);

  // Helper category table in AA:AB (hidden)
  dash.getRange('AA1:AB1').setValues([['Category', 'Count']]);
  dash.getRange('AA2').setFormula(
    '=IFERROR(QUERY(' + dataSheetName + '!F2:F, "select F, count(F) where F is not null group by F label count(F) \'\'", 0), {"Marketing", 0})'
  );
  dash.hideColumns(27, 2);

  buildSidebar_(
    dash,
    'GROWTH JOURNAL',
    'Blog CMS Overview',
    '="Live catalog: " & COUNTIF(' + dataSheetName + '!K2:K,"Published") & " published articles visible on your site, and " & COUNTIF(' + dataSheetName + '!K2:K,"Draft") & " drafts safely hidden."',
    'Filter by Status',
    ['All', 'Published', 'Draft'],
    'All',
    'Featured Only',
    ['All', 'Featured Only'],
    'All',
    ss.getUrl() + '#gid=' + dataSheet.getSheetId(),
    'Open Blogs Editor Tab'
  );

  buildKpiCard_(
    dash, 2, 5,
    'TOTAL ARTICLES',
    '=COUNTA(' + dataSheetName + '!C2:C)',
    '="All rows in Blogs sheet"',
    '=SPARKLINE(COUNTA(' + dataSheetName + '!C2:C), {"charttype","bar";"max",MAX(10,COUNTA(' + dataSheetName + '!C2:C));"color1","' + DASHBOARD_THEME.NAVY + '"})',
    DASHBOARD_THEME.NAVY
  );

  buildKpiCard_(
    dash, 2, 8,
    'PUBLISHED LIVE',
    '=COUNTIF(' + dataSheetName + '!K2:K,"Published")',
    '="Visible on website"',
    '=SPARKLINE(COUNTIF(' + dataSheetName + '!K2:K,"Published"), {"charttype","bar";"max",MAX(1,COUNTA(' + dataSheetName + '!C2:C));"color1","#16A34A"})',
    '#16A34A'
  );

  buildKpiCard_(
    dash, 2, 11,
    'DRAFTS (HIDDEN)',
    '=COUNTIF(' + dataSheetName + '!K2:K,"Draft")',
    '="Never exposed publicly"',
    '=SPARKLINE(COUNTIF(' + dataSheetName + '!K2:K,"Draft"), {"charttype","bar";"max",MAX(1,COUNTA(' + dataSheetName + '!C2:C));"color1","' + DASHBOARD_THEME.ORANGE + '"})',
    DASHBOARD_THEME.ORANGE
  );

  buildKpiCard_(
    dash, 2, 14,
    'FEATURED POSTS',
    '=COUNTIF(' + dataSheetName + '!L2:L, TRUE)',
    '="Prioritized on Home page"',
    '=SPARKLINE(COUNTIF(' + dataSheetName + '!L2:L, TRUE), {"charttype","bar";"max",MAX(1,COUNTA(' + dataSheetName + '!C2:C));"color1","' + DASHBOARD_THEME.TEAL + '"})',
    DASHBOARD_THEME.TEAL
  );

  // Left Chart Card: Articles by Category
  styleCardFrame_(dash, 7, 5, 11, 5, DASHBOARD_THEME.TEAL);
  dash.getRange(7, 5, 1, 5).merge()
    .setValue('  ARTICLES BY CATEGORY')
    .setFontWeight('bold').setFontSize(10).setFontColor(DASHBOARD_THEME.NAVY)
    .setVerticalAlignment('middle');

  var catChart = dash.newChart()
    .setChartType(Charts.ChartType.PIE)
    .addRange(dash.getRange('AA2:AB12'))
    .setPosition(8, 5, 8, 6)
    .setOption('pieHole', 0.45)
    .setOption('colors', [DASHBOARD_THEME.ORANGE, DASHBOARD_THEME.NAVY, DASHBOARD_THEME.TEAL, '#FFB265', '#66B6AF'])
    .setOption('backgroundColor', DASHBOARD_THEME.CARD_BG)
    .setOption('legend', { position: 'right', textStyle: { color: DASHBOARD_THEME.TEXT_DARK, fontSize: 10 } })
    .setOption('width', 480)
    .setOption('height', 245)
    .build();
  dash.insertChart(catChart);

  // Right Wide Card: Live Articles Catalog
  styleCardFrame_(dash, 7, 11, 20, 5, DASHBOARD_THEME.ORANGE);
  dash.getRange(7, 11, 1, 5).merge()
    .setValue('  ARTICLES CATALOG (FILTERED BY SIDEBAR)')
    .setFontWeight('bold').setFontSize(10).setFontColor(DASHBOARD_THEME.NAVY)
    .setVerticalAlignment('middle');

  dash.getRange(8, 11, 1, 5).setValues([['Title', 'Category', 'Published', 'Status', 'Featured']])
    .setFontWeight('bold').setFontSize(9).setFontColor(DASHBOARD_THEME.TEXT_MUTED)
    .setBackground('#F8FAFC').setVerticalAlignment('middle');

  var blogQuery =
    '=IFERROR(QUERY(' + dataSheetName + '!A2:M, ' +
    '"select C, F, J, K, L where C is not null" & ' +
    'IF(B15="All", "", " and K=\'" & B15 & "\'") & ' +
    'IF(B19="All", "", " and L=true") & ' +
    '" order by J desc limit 16", 0), "No matching articles found.")';
  dash.getRange(9, 11).setFormula(blogQuery);

  for (var br = 9; br <= 25; br++) {
    dash.setRowHeight(br, 28);
    dash.getRange(br, 11, 1, 5)
      .setFontSize(9.5)
      .setFontColor(DASHBOARD_THEME.TEXT_DARK)
      .setVerticalAlignment('middle')
      .setBorder(null, null, true, null, null, null, '#F1F5F9', SpreadsheetApp.BorderStyle.SOLID);
  }

  applyBlogStatusRules_(dash, dash.getRange('N9:N25'));

  Logger.log('Blogs Dashboard & CMS styling completed successfully.');
  return { ok: true, message: 'Blogs Dashboard created successfully.' };
}

/* ========================= Internal Dashboard Styling Helpers ========================= */

function recreateDashboardSheet_(ss, tabName) {
  var existing = ss.getSheetByName(tabName);
  if (existing) {
    ss.deleteSheet(existing);
  }
  return ss.insertSheet(tabName);
}

function setupDashboardCanvas_(sheet, rows, cols, kpiCount) {
  sheet.setHiddenGridlines(true);

  if (sheet.getMaxRows() < rows + 5) {
    sheet.insertRowsAfter(sheet.getMaxRows(), rows + 5 - sheet.getMaxRows());
  }
  if (sheet.getMaxColumns() < 34) {
    sheet.insertColumnsAfter(sheet.getMaxColumns(), 34 - sheet.getMaxColumns());
  }

  // Whole canvas soft slate background
  sheet.getRange(1, 1, rows + 5, cols + 2).setBackground(DASHBOARD_THEME.CANVAS_BG)
    .setFontFamily(DASHBOARD_THEME.FONT);

  // Column widths
  var widths = {
    1: 24,  // A: sidebar left pad
    2: 240, // B: sidebar body
    3: 24,  // C: sidebar right pad
    4: 22,  // D: gap
    5: 120, 6: 120, // KPI 1
    7: 18,  // gap
    8: 120, 9: 120, // KPI 2
    10: 18, // gap
    11: 120, 12: 120, // KPI 3
    13: 18, // gap
    14: 120, 15: 120, // KPI 4
    16: 24  // P: right margin
  };
  Object.keys(widths).forEach(function (colKey) {
    sheet.setColumnWidth(Number(colKey), widths[colKey]);
  });

  // Row heights
  sheet.setRowHeight(1, 18);
  sheet.setRowHeight(2, 26);
  sheet.setRowHeight(3, 46);
  sheet.setRowHeight(4, 22);
  sheet.setRowHeight(5, 32);
  sheet.setRowHeight(6, 18);
  sheet.setRowHeight(7, 30);
  sheet.setRowHeight(8, 26);
  sheet.setRowHeight(16, 18);
  sheet.setRowHeight(17, 30);
  sheet.setRowHeight(18, 26);
}

function buildSidebar_(
  sheet,
  brandTitle,
  subtitle,
  summaryFormula,
  filter1Label,
  filter1Options,
  filter1Default,
  filter2Label,
  filter2Options,
  filter2Default,
  rawSheetUrl,
  rawSheetLinkLabel
) {
  sheet.getRange(1, 1, 35, 3)
    .setBackground(DASHBOARD_THEME.NAVY)
    .setFontColor('#FFFFFF');

  // Top orange accent strip on sidebar
  sheet.getRange(1, 1, 1, 3).setBackground(DASHBOARD_THEME.ORANGE);

  sheet.getRange('B2').setValue(brandTitle)
    .setFontSize(13).setFontWeight('bold').setFontColor('#FFFFFF').setVerticalAlignment('bottom');
  sheet.getRange('B3').setValue(subtitle)
    .setFontSize(10).setFontColor('#FFAB6F').setVerticalAlignment('top');

  // Executive Status Summary Box
  sheet.getRange('B5').setValue('LIVE STATUS')
    .setFontSize(8.5).setFontWeight('bold').setFontColor('#94A3B8').setVerticalAlignment('bottom');
  sheet.getRange('B7:B11').merge()
    .setFormula(summaryFormula)
    .setBackground(DASHBOARD_THEME.NAVY_LIGHT)
    .setFontColor('#E2E8F0')
    .setFontSize(9.5)
    .setWrap(true)
    .setVerticalAlignment('middle')
    .setBorder(true, true, true, true, null, null, '#1E5A6E', SpreadsheetApp.BorderStyle.SOLID);

  // Interactive Dropdown 1 (B15)
  sheet.getRange('B14').setValue(filter1Label.toUpperCase())
    .setFontSize(8.5).setFontWeight('bold').setFontColor('#94A3B8').setVerticalAlignment('bottom');
  var f1Rule = SpreadsheetApp.newDataValidation().requireValueInList(filter1Options, true).setAllowInvalid(false).build();
  sheet.getRange('B15').setValue(filter1Default)
    .setDataValidation(f1Rule)
    .setBackground('#FFFFFF').setFontColor(DASHBOARD_THEME.NAVY).setFontWeight('bold').setFontSize(10)
    .setVerticalAlignment('middle');

  // Interactive Dropdown 2 (B19)
  sheet.getRange('B18').setValue(filter2Label.toUpperCase())
    .setFontSize(8.5).setFontWeight('bold').setFontColor('#94A3B8').setVerticalAlignment('bottom');
  var f2Rule = SpreadsheetApp.newDataValidation().requireValueInList(filter2Options, true).setAllowInvalid(false).build();
  sheet.getRange('B19').setValue(filter2Default)
    .setDataValidation(f2Rule)
    .setBackground('#FFFFFF').setFontColor(DASHBOARD_THEME.NAVY).setFontWeight('bold').setFontSize(10)
    .setVerticalAlignment('middle');

  // Quick Navigation
  sheet.getRange('B22').setValue('QUICK NAVIGATION')
    .setFontSize(8.5).setFontWeight('bold').setFontColor('#94A3B8').setVerticalAlignment('bottom');
  sheet.getRange('B23').setFormula('=HYPERLINK("' + rawSheetUrl + '", "↗ ' + rawSheetLinkLabel + '")')
    .setFontColor('#FFAB6F').setFontSize(10).setFontWeight('bold');
  sheet.getRange('B24').setFormula('=HYPERLINK("https://growthmarketingservice.com", "↗ Live Website")')
    .setFontColor('#CBD5E1').setFontSize(9.5);
}

function styleCardFrame_(sheet, startRow, startCol, numRows, numCols, topAccentColor) {
  var cardRange = sheet.getRange(startRow, startCol, numRows, numCols);
  cardRange.setBackground(DASHBOARD_THEME.CARD_BG)
    .setBorder(true, true, true, true, null, null, DASHBOARD_THEME.CARD_BORDER, SpreadsheetApp.BorderStyle.SOLID);
  sheet.getRange(startRow, startCol, 1, numCols)
    .setBorder(true, null, null, null, null, null, topAccentColor, SpreadsheetApp.BorderStyle.SOLID_THICK);
}

function buildKpiCard_(sheet, startRow, startCol, label, valueFormula, subFormula, sparkFormula, accentColor, numberFormat) {
  styleCardFrame_(sheet, startRow, startCol, 4, 2, accentColor);

  sheet.getRange(startRow, startCol, 1, 2).merge()
    .setValue('  ' + label)
    .setFontSize(8.5).setFontWeight('bold').setFontColor(DASHBOARD_THEME.TEXT_MUTED)
    .setVerticalAlignment('bottom');

  var valRange = sheet.getRange(startRow + 1, startCol, 1, 2).merge()
    .setFormula(valueFormula)
    .setFontSize(26).setFontWeight('bold').setFontColor(DASHBOARD_THEME.NAVY)
    .setHorizontalAlignment('left').setVerticalAlignment('middle');
  if (numberFormat) {
    valRange.setNumberFormat(numberFormat);
  }

  sheet.getRange(startRow + 2, startCol, 1, 2).merge()
    .setFormula(subFormula)
    .setFontSize(9).setFontColor(accentColor)
    .setVerticalAlignment('top');

  sheet.getRange(startRow + 3, startCol, 1, 2).merge()
    .setFormula(sparkFormula)
    .setVerticalAlignment('middle');
}

function populateEnquiriesMetrics_(dash, dataSheetName) {
  // 14-day dates + daily counts in AA:AB
  dash.getRange('AA1:AB1').setValues([['Date', 'Enquiries']]);
  for (var i = 0; i < 14; i++) {
    var row = 2 + i;
    var offset = i - 13;
    dash.getRange(row, 27).setFormula('=TODAY()' + (offset === 0 ? '' : offset));
    dash.getRange(row, 28).setFormula('=COUNTIFS(' + dataSheetName + '!$B$2:$B, TEXT(AA' + row + ',"yyyy-MM-dd")&"*")');
  }

  // Pipeline stages in AC:AD
  dash.getRange('AC1:AD1').setValues([['Stage', 'Count']]);
  var stages = ['New', 'Contacted', 'Qualified', 'Proposal Sent', 'Won', 'Closed'];
  for (var s = 0; s < stages.length; s++) {
    var sr = 2 + s;
    dash.getRange(sr, 29).setValue(stages[s]);
    dash.getRange(sr, 30).setFormula('=COUNTIF(' + dataSheetName + '!$J$2:$J, AC' + sr + ')');
  }

  // Services in AE:AF
  dash.getRange('AE1:AF1').setValues([['Service', 'Count']]);
  for (var k = 0; k < CONFIG.ALLOWED_SERVICES.length; k++) {
    var kr = 2 + k;
    dash.getRange(kr, 31).setValue(CONFIG.ALLOWED_SERVICES[k]);
    dash.getRange(kr, 32).setFormula('=COUNTIF(' + dataSheetName + '!$G$2:$G, AE' + kr + ')');
  }
}

function styleEnquiriesDataSheet_(sheet) {
  sheet.setHiddenGridlines(true);
  sheet.setFrozenRows(1);

  var maxRows = Math.min(sheet.getMaxRows(), 250);
  var totalCols = CONFIG.ENQUIRIES_HEADERS.length;

  // Header row (Row 1 preserved untouched in text/order)
  sheet.setRowHeight(1, 38);
  sheet.getRange(1, 1, 1, totalCols)
    .setBackground(DASHBOARD_THEME.NAVY)
    .setFontColor('#FFFFFF')
    .setFontWeight('bold')
    .setFontSize(10)
    .setFontFamily(DASHBOARD_THEME.FONT)
    .setVerticalAlignment('middle');

  if (maxRows > 1) {
    var bodyRange = sheet.getRange(2, 1, maxRows - 1, totalCols);
    bodyRange.setFontFamily(DASHBOARD_THEME.FONT)
      .setFontSize(10)
      .setVerticalAlignment('middle')
      .setBorder(null, null, true, null, null, null, '#E2E8F0', SpreadsheetApp.BorderStyle.SOLID);

    // Clip long Message & SourcePage columns so rows stay tidy
    sheet.getRange(2, 8, maxRows - 1, 2).setWrapStrategy(SpreadsheetApp.WrapStrategy.CLIP);
    sheet.setRowHeights(2, Math.min(maxRows - 1, 100), 38);

    // Status dropdown + color pills
    var statusRule = SpreadsheetApp.newDataValidation()
      .requireValueInList(['New', 'Contacted', 'Qualified', 'Proposal Sent', 'Won', 'Closed'], true)
      .setAllowInvalid(true)
      .build();
    var statusCol = sheet.getRange(2, 10, maxRows - 1, 1);
    statusCol.setDataValidation(statusRule).setHorizontalAlignment('center').setFontWeight('bold');
    applyStatusPillRules_(sheet, statusCol);
  }

  var colWidths = [165, 165, 150, 145, 190, 160, 190, 260, 170, 130];
  for (var c = 0; c < colWidths.length; c++) {
    sheet.setColumnWidth(c + 1, colWidths[c]);
  }
}

function styleBlogsDataSheet_(sheet) {
  sheet.setHiddenGridlines(true);
  sheet.setFrozenRows(1);

  var maxRows = Math.min(sheet.getMaxRows(), 200);
  var totalCols = CONFIG.BLOGS_HEADERS.length;

  sheet.setRowHeight(1, 38);
  sheet.getRange(1, 1, 1, totalCols)
    .setBackground(DASHBOARD_THEME.NAVY)
    .setFontColor('#FFFFFF')
    .setFontWeight('bold')
    .setFontSize(10)
    .setFontFamily(DASHBOARD_THEME.FONT)
    .setVerticalAlignment('middle');

  if (maxRows > 1) {
    sheet.getRange(2, 1, maxRows - 1, totalCols)
      .setFontFamily(DASHBOARD_THEME.FONT)
      .setFontSize(10)
      .setVerticalAlignment('middle')
      .setBorder(null, null, true, null, null, null, '#E2E8F0', SpreadsheetApp.BorderStyle.SOLID);

    // Wrap Title & Excerpt; Clip long Content & ImageURL so rows stay uniform
    sheet.getRange(2, 3, maxRows - 1, 2).setWrapStrategy(SpreadsheetApp.WrapStrategy.WRAP);
    sheet.getRange(2, 5, maxRows - 1, 1).setWrapStrategy(SpreadsheetApp.WrapStrategy.CLIP);
    sheet.getRange(2, 7, maxRows - 1, 1).setWrapStrategy(SpreadsheetApp.WrapStrategy.CLIP);
    sheet.setRowHeights(2, Math.min(maxRows - 1, 100), 46);

    // Checkboxes on Featured (Col L = 12)
    sheet.getRange(2, 12, maxRows - 1, 1).insertCheckboxes();

    // Status pills on Col K (11)
    var statusCol = sheet.getRange(2, 11, maxRows - 1, 1);
    statusCol.setHorizontalAlignment('center').setFontWeight('bold');
    applyBlogStatusRules_(sheet, statusCol);
  }

  var colWidths = [70, 170, 230, 230, 260, 145, 180, 150, 140, 115, 115, 90, 200];
  for (var c = 0; c < colWidths.length; c++) {
    sheet.setColumnWidth(c + 1, colWidths[c]);
  }
}

function applyStatusPillRules_(sheet, range) {
  var rules = sheet.getConditionalFormatRules();
  var specs = [
    { text: 'New', bg: '#FFEDD5', fg: '#C2410C' },
    { text: 'Contacted', bg: '#DBEAFE', fg: '#1D4ED8' },
    { text: 'Qualified', bg: '#E0F2FE', fg: '#0369A1' },
    { text: 'Proposal Sent', bg: '#EDE9FE', fg: '#6D28D9' },
    { text: 'Won', bg: '#DCFCE7', fg: '#15803D' },
    { text: 'Closed', bg: '#F1F5F9', fg: '#475569' }
  ];
  specs.forEach(function (item) {
    rules.push(
      SpreadsheetApp.newConditionalFormatRule()
        .whenTextEqualTo(item.text)
        .setBackground(item.bg)
        .setFontColor(item.fg)
        .setBold(true)
        .setRanges([range])
        .build()
    );
  });
  sheet.setConditionalFormatRules(rules);
}

function applyBlogStatusRules_(sheet, range) {
  var rules = sheet.getConditionalFormatRules();
  rules.push(
    SpreadsheetApp.newConditionalFormatRule()
      .whenTextEqualTo('Published')
      .setBackground('#DCFCE7')
      .setFontColor('#15803D')
      .setBold(true)
      .setRanges([range])
      .build()
  );
  rules.push(
    SpreadsheetApp.newConditionalFormatRule()
      .whenTextEqualTo('Draft')
      .setBackground('#FEF3C7')
      .setFontColor('#B45309')
      .setBold(true)
      .setRanges([range])
      .build()
  );
  sheet.setConditionalFormatRules(rules);
}
