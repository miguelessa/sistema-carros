

function escapeCell(value) {
  if (value === null || value === undefined) return ''
  let str = String(value)

                                                                          
  if (typeof value === 'string' && /^[\s\uFEFF]*[=+@-]/u.test(str)) {
    str = `'${str}`
  }

  if (/[",;\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`
  }
  return str
}

export function exportToCSV(filename, columns, rows) {

  const header = columns.map(c => escapeCell(c.label)).join(';')
  const body = rows.map(row => columns.map(c => escapeCell(row[c.key])).join(';')).join("\n")

  const csv = '' + header + "\n" + body

  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  const date = new Date().toISOString().slice(0, 10)
  link.href = url
  link.download = `${filename}_${date}.csv`
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  setTimeout(() => URL.revokeObjectURL(url), 100)
}
