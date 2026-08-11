
const fs = require('fs');
let code = fs.readFileSync('src/pages/admin/EmployeeFormPage.jsx', 'utf8');

code = code.replace(/<h5 className=\"mb-4 pb-2 border-bottom fw-bold\" style=\{\{ color: '#F26522' \}\}>/g, '<h6 className=\"mb-4 pb-2 border-bottom fw-bold text-dark\">');
code = code.replace(/<\/h5>/g, '</h6>');

code = code.replace(/className=\"col-md-6\"/g, 'className=\"col-6\"');

fs.writeFileSync('src/pages/admin/EmployeeFormPage.jsx', code, 'utf8');
console.log('Done!');

