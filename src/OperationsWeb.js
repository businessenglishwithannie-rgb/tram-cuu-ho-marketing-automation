/** Web portal for the Trạm MKT operations dashboard. */
function doGet() {
  var template = HtmlService.createTemplateFromFile('OperationsPortal');
  template.googleClientId = props_().getProperty('GOOGLE_CLIENT_ID') || '';
  return template.evaluate().setTitle('Trạm MKT | Vận hành').addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

function setupPortal() {
  var ss = book_();
  var specs = {
    'Work': ['ID','Tiêu đề','Ngày','Giờ','Loại việc','Thương hiệu','Người phụ trách','Email phụ trách','Trạng thái','Ghi chú','Google Event ID','Người tạo'],
    'CRM': ['ID','Tên khách hàng','Ngành hàng','Liên hệ','Email','Trạng thái','Người phụ trách','Email phụ trách','Ngày liên hệ tiếp','Ghi chú'],
    'Finance': ['ID','Ngày','Loại','Hạng mục','Khách hàng','Số tiền VND','Ghi chú','Người ghi nhận'],
    'PortalMembers': ['Email','Tên hiển thị','Vai trò','Đang hoạt động']
  };
  Object.keys(specs).forEach(function(name) {
    var sh = ss.getSheetByName(name) || ss.insertSheet(name);
    if (sh.getLastRow() === 0) sh.getRange(1,1,1,specs[name].length).setValues([specs[name]]);
    sh.setFrozenRows(1);
    sh.getRange(1,1,1,specs[name].length).setBackground('#202631').setFontColor('#ffffff').setFontWeight('bold');
  });
  var finance = ss.getSheetByName('Finance');
  var props=props_();
  if (!props.getProperty('WORK_CALENDAR_ID')) { var cal=CalendarApp.createCalendar('Trạm MKT - Lịch công việc'); props.setProperty('WORK_CALENDAR_ID',cal.getId()); }
  var protections = finance.getProtections(SpreadsheetApp.ProtectionType.SHEET);
  if (!protections.length) finance.protect().setDescription('Finance data - admin only');
  return 'Portal sheets are ready. Configure GOOGLE_CLIENT_ID, ADMIN_EMAILS and STAFF_EMAILS in Script Properties.';
}

function loginWithGoogle(idToken) {
  if (!idToken || String(idToken).length > 10000) throw new Error('Đăng nhập Google không hợp lệ.');
  var clientId = props_().getProperty('GOOGLE_CLIENT_ID');
  if (!clientId) throw new Error('Admin cần cấu hình GOOGLE_CLIENT_ID trước khi mở cổng đăng nhập.');
  var response = UrlFetchApp.fetch('https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(idToken), {muteHttpExceptions:true});
  if (response.getResponseCode() !== 200) throw new Error('Google không xác thực được tài khoản này.');
  var claims = JSON.parse(response.getContentText());
  var email = String(claims.email || '').trim().toLowerCase();
  var validAud = String(claims.aud || '') === String(clientId);
  var verified = String(claims.email_verified) === 'true';
  var issuerOk = ['accounts.google.com','https://accounts.google.com'].indexOf(String(claims.iss || '')) >= 0;
  if (!email || !validAud || !verified || !issuerOk || Number(claims.exp || 0) * 1000 < Date.now()) throw new Error('Phiên đăng nhập Google không hợp lệ.');
  var role = portalRole_(email);
  if (!role) throw new Error('Tài khoản Google này chưa được Admin cấp quyền vào Trạm.');
  var token = Utilities.getUuid() + Utilities.getUuid();
  CacheService.getScriptCache().put('portal:' + token, email, 14400);
  return {token:token, user:{email:email, name:String(claims.name || email.split('@')[0]), role:role}};
}

function portalRole_(email) {
  var normalized = String(email || '').toLowerCase();
  var admins = portalEmails_('ADMIN_EMAILS');
  var legacyAdmin = String(props_().getProperty('ADMIN_EMAIL') || '').trim().toLowerCase();
  if (admins.indexOf(normalized) >= 0 || normalized === legacyAdmin) return 'admin';
  var staff = portalEmails_('STAFF_EMAILS');
  if (staff.indexOf(normalized) >= 0) return 'staff';
  var ssid = props_().getProperty('SPREADSHEET_ID');
  if (ssid) {
    var sh = SpreadsheetApp.openById(ssid).getSheetByName('PortalMembers');
    if (sh && sh.getLastRow() > 1) {
      var rows = sh.getRange(2,1,sh.getLastRow()-1,4).getValues();
      for (var i=0;i<rows.length;i++) if (String(rows[i][0]).toLowerCase()===normalized && rows[i][3]!==false && String(rows[i][3]).toLowerCase()!=='false') {
        var r=String(rows[i][2]||'').toLowerCase(); if (r==='admin'||r==='staff') return r;
      }
    }
  }
  return '';
}
function portalEmails_(key) { return String(props_().getProperty(key)||'').split(/[;,\s]+/).map(function(x){return x.trim().toLowerCase();}).filter(Boolean); }
function portalSession_(token) {
  var cache=CacheService.getScriptCache();
  var email=token ? cache.get('portal:'+String(token)) : '';
  var role=email ? portalRole_(email) : '';
  if (!email || !role) throw new Error('Phiên đã hết hạn hoặc tài khoản đã bị thu hồi. Vui lòng đăng nhập lại.');
  return {email:email,role:role};
}
function requireAdmin_(session) { if (session.role!=='admin') throw new Error('Bạn không có quyền truy cập dữ liệu này.'); }
function portalSheet_(name) { var sh=book_().getSheetByName(name); if(!sh) throw new Error('Chưa khởi tạo dữ liệu Portal. Admin hãy chạy setupPortal().'); return sh; }
function portalRows_(name) { var sh=portalSheet_(name), n=sh.getLastRow(); if(n<2)return []; return sh.getRange(2,1,n-1,sh.getLastColumn()).getValues(); }
function portalDate_(d) { return Utilities.formatDate(d,APP.tz,'yyyy-MM-dd'); }
function portalTime_(d) { return Utilities.formatDate(d,APP.tz,'HH:mm'); }
function portalDashboard(token) {
  var s=portalSession_(token), now=new Date(), from=new Date(now.getTime()-86400000), to=new Date(now.getTime()+14*86400000);
  var events=portalCalendar_().getEvents(from,to).map(function(e){return {id:e.getId(),title:e.getTitle(),start:e.getStartTime().toISOString(),end:e.getEndTime().toISOString(),description:e.getDescription()||''};});
  var work=portalRows_('Work').filter(function(r){return s.role==='admin'||String(r[7]).toLowerCase()===s.email;}).map(function(r){return {id:r[0],title:r[1],date:r[2] instanceof Date?portalDate_(r[2]):String(r[2]),time:r[3] instanceof Date?portalTime_(r[3]):String(r[3]),type:r[4],brand:r[5],owner:r[6],status:r[8],notes:r[9]};});
  var crm=portalRows_('CRM').filter(function(r){return s.role==='admin'||String(r[7]).toLowerCase()===s.email;}).map(function(r){return {name:r[1],industry:r[2],contact:r[3],email:r[4],status:r[5],owner:r[6],nextContact:r[8] instanceof Date?portalDate_(r[8]):String(r[8]),notes:r[9]};});
  var result={user:s,events:events,work:work,crm:crm,content:portalRows_('Content').slice(-20).reverse().map(function(r){return {date:r[1] instanceof Date?portalDate_(r[1]):String(r[1]),time:r[2] instanceof Date?portalTime_(r[2]):String(r[2]),title:r[5],brand:r[3],status:r[11],owner:''};})};
  if(s.role==='admin') {
    var fin=portalRows_('Finance');
    var revenue=0,expense=0,monthKey=Utilities.formatDate(now,APP.tz,'yyyy-MM');
    fin.forEach(function(r){var dateVal=r[1] instanceof Date?portalDate_(r[1]):String(r[1]||'');if(dateVal.slice(0,7)!==monthKey)return;var amount=Number(r[5])||0;if(String(r[2]).toLowerCase()==='thu')revenue+=amount;else expense+=amount;});
    result.finance={revenue:revenue,expense:expense,profit:revenue-expense,rows:fin.slice(-30).reverse().map(function(r){return {date:r[1] instanceof Date?portalDate_(r[1]):String(r[1]),type:r[2],category:r[3],client:r[4],amount:Number(r[5])||0,note:r[6]};})};
  }
  return result;
}
function createPortalEvent(token, input) {
  var s=portalSession_(token), x=input||{}, title=String(x.title||'').trim();
  if(!title||title.length>180)throw new Error('Tên công việc cần từ 1 đến 180 ký tự.');
  if(!/^\d{4}-\d{2}-\d{2}$/.test(String(x.date||''))||!/^([01]\d|2[0-3]):[0-5]\d$/.test(String(x.time||'')))throw new Error('Ngày hoặc giờ chưa hợp lệ.');
  var d=new Date(String(x.date)+'T'+String(x.time)+':00+07:00'); if(!Number.isFinite(d.getTime()))throw new Error('Ngày giờ không hợp lệ.');
  var end=new Date(d.getTime()+Math.max(15,Math.min(480,Number(x.duration)||30))*60000);
  var type=['Đăng bài','Khách hàng','Nội bộ','Deadline'].indexOf(String(x.type))>=0?String(x.type):'Nội bộ';
  var description=['Loại: '+type,'Thương hiệu: '+String(x.brand||'Trạm MKT'),'Phụ trách: '+String(x.owner||s.email),'Ghi chú: '+String(x.notes||'')].join('\n');
  var ownerEmail=s.role==='admin'?String(x.ownerEmail||s.email).trim().toLowerCase():s.email; var owner=s.role==='admin'?String(x.owner||ownerEmail):s.email; var sh=portalSheet_('Work'),row=sh.getLastRow()+1,id=Utilities.getUuid(); sh.appendRow([id,title,String(x.date),String(x.time),type,String(x.brand||'Trạm MKT'),owner,ownerEmail,'Đang làm',String(x.notes||''),'',s.email]); var ev=portalCalendar_().createEvent(title,d,end,{description:description}); sh.getRange(row,11).setValue(ev.getId());
  return {id:ev.getId(),title:title};
}
function portalCalendar_( ){ var id=props_().getProperty('WORK_CALENDAR_ID'); if(!id) throw new Error('Admin hãy chạy setupPortal() để tạo lịch công việc Trạm.'); var cal=CalendarApp.getCalendarById(id); if(!cal) throw new Error('Không tìm thấy lịch công việc Trạm. Kiểm tra WORK_CALENDAR_ID.'); return cal; }
function portalCalendarEvents(token,fromIso,toIso) { portalSession_(token); var from=new Date(fromIso),to=new Date(toIso); if(!Number.isFinite(from.getTime())||!Number.isFinite(to.getTime())||to<=from||to-from>40*86400000)throw new Error('Khoảng thời gian lịch không hợp lệ.'); return portalCalendar_().getEvents(from,to).map(function(e){return {id:e.getId(),title:e.getTitle(),start:e.getStartTime().toISOString(),end:e.getEndTime().toISOString(),description:e.getDescription()||''};}); }
function createCrmRecord(token,input) { var s=portalSession_(token),x=input||{}; var name=String(x.name||'').trim(); if(!name||name.length>160)throw new Error('Tên khách hàng cần từ 1 đến 160 ký tự.'); var ownerEmail=s.role==='admin'?String(x.ownerEmail||s.email).trim().toLowerCase():s.email; var owner=s.role==='admin'?String(x.owner||ownerEmail):s.email; portalSheet_('CRM').appendRow([Utilities.getUuid(),name,String(x.industry||''),String(x.contact||''),String(x.email||''),'Lead mới',owner,ownerEmail,'',String(x.notes||'')]); return true; }
function portalFinance(token) { var s=portalSession_(token);requireAdmin_(s);return portalRows_('Finance').slice(-100).reverse().map(function(r){return {date:r[1] instanceof Date?portalDate_(r[1]):String(r[1]),type:r[2],category:r[3],client:r[4],amount:Number(r[5])||0,note:r[6]};}); }
function createFinanceRecord(token,input) { var s=portalSession_(token);requireAdmin_(s);var x=input||{},amount=Number(x.amount);if(!Number.isFinite(amount)||amount<=0)throw new Error('Số tiền phải lớn hơn 0.');if(['Thu','Chi'].indexOf(x.type)<0)throw new Error('Loại giao dịch không hợp lệ.');portalSheet_('Finance').appendRow([Utilities.getUuid(),String(x.date||portalDate_(new Date())),x.type,String(x.category||''),String(x.client||''),amount,String(x.note||''),s.email]);return true; }
function portalLogout(token) { if(token)CacheService.getScriptCache().remove('portal:'+String(token)); return true; }
