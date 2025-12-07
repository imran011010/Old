import { useEffect, useMemo, useRef, useState } from 'react'
import { jsPDF } from 'jspdf'
import html2canvas from 'html2canvas'
import './App.css'

const storeInfo = {
  name: 'KIDZ ZONE',
  tagline: 'TELHATTA BAZAR, SIWAN',
  phone: '9955096508',
}

const STORAGE_KEY = 'kidz-zone-invoice-state'

const createBillNumber = () =>
  `KZ-${new Date().getFullYear().toString().slice(-2)}${
    Math.floor(Math.random() * 9000) + 1000
  }`

const blankBill = () => ({
  billTo: '',
  customerNumber: '',
  billNumber: createBillNumber(),
  prevDue: '0',
  amountPaid: '0',
  notes: '',
})

const blankItem = { name: '', qty: '', price: '' }

const catalogItems = [
  'Jeans',
  'Shirt',
  'Pant',
  'T-Shirt',
  'Kurta Set',
  'Frock',
  'Shorts',
  'Leggings',
  'Sweater',
  'Jacket',
  'School Uniform',
  'Socks',
  'Cap',
  'Innerwear',
  'Accessories',
]

const initialState =
  typeof window !== 'undefined'
    ? (() => {
        try {
          const saved = localStorage.getItem(STORAGE_KEY)
          if (saved) {
            const parsed = JSON.parse(saved)
            return {
              billInfo: { ...blankBill(), ...parsed.billInfo },
              items: parsed.items || [],
            }
          }
        } catch (err) {
          console.warn('Unable to read saved invoice, starting fresh', err)
        }
        return { billInfo: blankBill(), items: [] }
      })()
    : { billInfo: blankBill(), items: [] }

const formatCurrency = (value = 0) =>
  Number(value || 0).toLocaleString('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
  })

const cleanNumber = (value) => Number(value || 0)

function App() {
  const [billInfo, setBillInfo] = useState(initialState.billInfo)
  const [items, setItems] = useState(initialState.items)
  const [currentItem, setCurrentItem] = useState(blankItem)
  const [customItemMode, setCustomItemMode] = useState(false)
  const [pdfName, setPdfName] = useState('kidz-zone-invoice')
  const [message, setMessage] = useState('')
  const invoiceRef = useRef(null)

  useEffect(() => {
    if (typeof window === 'undefined') return
    const snapshot = JSON.stringify({ billInfo, items })
    localStorage.setItem(STORAGE_KEY, snapshot)
  }, [billInfo, items])

  const totals = useMemo(() => {
    const totalQty = items.reduce(
      (acc, item) => acc + Number(item.qty || 0),
      0,
    )
    const subTotal = items.reduce(
      (acc, item) => acc + Number(item.qty || 0) * Number(item.price || 0),
      0,
    )
    const prevDue = cleanNumber(billInfo.prevDue)
    const rawPaid = cleanNumber(billInfo.amountPaid)
    const grandTotal = subTotal + prevDue
    const cashPaid = Math.min(rawPaid, grandTotal)
    const currentDue = Math.max(grandTotal - cashPaid, 0)

    return { totalQty, subTotal, prevDue, grandTotal, cashPaid, currentDue }
  }, [items, billInfo])

  const isPaid = totals.grandTotal > 0 && totals.currentDue === 0

  const setStatus = (text) => {
    setMessage(text)
    if (!text) return
    setTimeout(() => setMessage(''), 2500)
  }

  const handleBillInfoChange = (field, value) => {
    setBillInfo((prev) => ({ ...prev, [field]: value }))
  }

  const handleItemField = (field, value) => {
    setCurrentItem((prev) => ({ ...prev, [field]: value }))
  }

  const handleSelectCatalogItem = (value) => {
    if (!value) {
      setCustomItemMode(false)
      setCurrentItem((prev) => ({ ...prev, name: '' }))
      return
    }
    if (value === '__custom') {
      setCustomItemMode(true)
      setCurrentItem((prev) => ({ ...prev, name: '' }))
      return
    }
    setCustomItemMode(false)
    setCurrentItem((prev) => ({ ...prev, name: value }))
  }

  const handleAddItem = () => {
    const name = currentItem.name.trim()
    const qty = Number(currentItem.qty)
    const price = Number(currentItem.price)

    if (!name || qty <= 0 || price <= 0) {
      setStatus('Fill item name, qty and price before adding.')
      return
    }

    const id =
      typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random()}`

    setItems((prev) => [...prev, { id, name, qty, price }])
    setCurrentItem(blankItem)
    setCustomItemMode(false)
    setStatus('Item added')
  }

  const handleRemoveItem = (id) => {
    setItems((prev) => prev.filter((item) => item.id !== id))
  }

  const handleClearAll = () => {
    setItems([])
    setBillInfo(blankBill())
    setStatus('Invoice cleared')
    if (typeof window !== 'undefined') {
      localStorage.removeItem(STORAGE_KEY)
    }
  }

  const markAsPaid = () => {
    if (!totals.grandTotal) return
    const paidValue = isPaid ? '0' : totals.grandTotal.toFixed(2)
    handleBillInfoChange('amountPaid', paidValue)
    setStatus(isPaid ? 'Marked as unpaid' : 'Invoice marked as paid')
  }

  const handleWhatsAppShare = () => {
    if (!items.length) {
      setStatus('Add at least one item before sharing.')
      return
    }

    const lines = [
      `*${storeInfo.name}*`,
      storeInfo.tagline,
      '',
      `Invoice: ${billInfo.billNumber || 'N/A'}`,
      `Client: ${billInfo.billTo || 'Customer'}`,
      `Total Qty: ${totals.totalQty}`,
      `Total Amount: ${formatCurrency(totals.grandTotal)}`,
      `Paid: ${formatCurrency(totals.cashPaid)}`,
      `Current Due: ${formatCurrency(totals.currentDue)}`,
    ]
    const search = new URLSearchParams({
      text: lines.join('\n'),
    })
    const digits = (billInfo.customerNumber || '').replace(/\D/g, '')
    const url = `https://wa.me/${digits || ''}?${search.toString()}`
    window.open(url, '_blank', 'noopener,noreferrer')
  }

  const handleGenerateInvoice = () => {
    if (!items.length) {
      setStatus('Please add items before generating the invoice.')
      return
    }
    window.print()
  }

  const handleDownloadPdf = async () => {
    if (!invoiceRef.current) return
    if (!items.length) {
      setStatus('Add at least one item before exporting PDF.')
      return
    }
    const canvas = await html2canvas(invoiceRef.current, {
      scale: 2,
      backgroundColor: '#ffffff',
    })
    const imgData = canvas.toDataURL('image/png')
    const pdf = new jsPDF('p', 'pt', 'a4')
    const width = pdf.internal.pageSize.getWidth()
    const height = (canvas.height * width) / canvas.width
    pdf.addImage(imgData, 'PNG', 0, 0, width, height)
    pdf.save(`${pdfName || 'invoice'}.pdf`)
    setStatus('PDF downloaded')
  }

  const today = new Date()
  const dateString = today.toLocaleDateString('en-GB')
  const timeString = today.toLocaleTimeString('en-IN', {
    hour: 'numeric',
    minute: 'numeric',
  })

  return (
    <div className="app-shell">
      <section className="actions non-print">
      <div>
          <button className="btn primary" onClick={handleGenerateInvoice}>
            Generate Invoice
          </button>
          <button className="btn success" onClick={handleWhatsAppShare}>
            WhatsApp
          </button>
          <button className="btn danger" onClick={handleClearAll}>
            Clear All
          </button>
        </div>
        <div className="secondary-actions">
          <button
            className={`btn pill ${isPaid ? 'paid' : ''}`}
            onClick={markAsPaid}
          >
            {isPaid ? 'Paid' : 'Mark Paid'}
          </button>
          <div className="pdf-field">
            <input
              type="text"
              placeholder="PDF name"
              value={pdfName}
              onChange={(e) => setPdfName(e.target.value)}
            />
            <button className="btn purple" onClick={handleDownloadPdf}>
              BillToPDF
            </button>
          </div>
        </div>
        {message && <p className="status">{message}</p>}
      </section>

      <main className="layout">
        <section className="panel non-print">
          <header className="brand">
            <h1>{storeInfo.name}</h1>
            <p>{storeInfo.tagline}</p>
            <span>PH.: {storeInfo.phone}</span>
          </header>

          <div className="field-group">
            <label>Bill to</label>
            <input
              value={billInfo.billTo}
              onChange={(e) => handleBillInfoChange('billTo', e.target.value)}
              placeholder="Customer name"
            />
          </div>
          <div className="field-row">
            <div className="field-group">
              <label>Contact number</label>
              <input
                value={billInfo.customerNumber}
                onChange={(e) =>
                  handleBillInfoChange('customerNumber', e.target.value)
                }
                placeholder="90xxxxxxx"
              />
            </div>
            <div className="field-group">
              <label>Bill No.</label>
              <input
                value={billInfo.billNumber}
                onChange={(e) =>
                  handleBillInfoChange('billNumber', e.target.value)
                }
              />
            </div>
          </div>

          <div className="item-grid">
            <div className="field-group">
              <label>Item name</label>
              <select
                value={customItemMode ? '__custom' : currentItem.name}
                onChange={(e) => handleSelectCatalogItem(e.target.value)}
              >
                <option value="">Select item</option>
                {catalogItems.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
                <option value="__custom">Custom item</option>
              </select>
              {customItemMode && (
                <input
                  value={currentItem.name}
                  onChange={(e) => handleItemField('name', e.target.value)}
                  placeholder="Enter custom item"
                />
              )}
            </div>
            <div className="field-group">
              <label>Qty</label>
              <input
                type="number"
                min="0"
                value={currentItem.qty}
                onChange={(e) => handleItemField('qty', e.target.value)}
                placeholder="0"
              />
            </div>
            <div className="field-group">
              <label>Price</label>
              <input
                type="number"
                min="0"
                value={currentItem.price}
                onChange={(e) => handleItemField('price', e.target.value)}
                placeholder="0"
              />
            </div>
          </div>
          <button className="btn add" onClick={handleAddItem}>
            Add to Cart
          </button>

          <div className="table-wrapper">
            <div className="table-head">
              <span>Item</span>
              <span>Price</span>
              <span>Qty</span>
              <span>Amount</span>
              <span />
      </div>
            {items.length ? (
              items.map((item, index) => (
                <div className="table-row" key={item.id}>
                  <span>
                    {index + 1}. {item.name}
                  </span>
                  <span>{formatCurrency(item.price)}</span>
                  <span>{item.qty}</span>
                  <span>{formatCurrency(item.qty * item.price)}</span>
                  <button
                    className="remove"
                    onClick={() => handleRemoveItem(item.id)}
                    aria-label="Remove item"
                  >
                    ×
        </button>
                </div>
              ))
            ) : (
              <p className="empty">No items yet</p>
            )}
          </div>

          <div className="summary">
            <div>
              <small>Total Qty</small>
              <strong>{totals.totalQty}</strong>
            </div>
            <div>
              <small>Amount</small>
              <strong>{formatCurrency(totals.subTotal)}</strong>
            </div>
          </div>

          <div className="field-group">
            <label>Previous dues</label>
            <input
              type="number"
              value={billInfo.prevDue}
              onChange={(e) => handleBillInfoChange('prevDue', e.target.value)}
            />
          </div>
          <div className="field-group">
            <label>Amount paid</label>
            <input
              type="number"
              value={billInfo.amountPaid}
              onChange={(e) =>
                handleBillInfoChange('amountPaid', e.target.value)
              }
            />
          </div>
          <div className="field-group">
            <label>Notes</label>
            <textarea
              rows={2}
              value={billInfo.notes}
              onChange={(e) => handleBillInfoChange('notes', e.target.value)}
              placeholder="Any custom info for the invoice"
            />
          </div>

          <div className="totals">
            <div>
              <span>Current Due</span>
              <strong className="due">{formatCurrency(totals.currentDue)}</strong>
            </div>
            <div>
              <span>Total</span>
              <strong>{formatCurrency(totals.grandTotal)}</strong>
            </div>
          </div>
        </section>

        <section className="panel invoice-preview" ref={invoiceRef} id="printable">
          <header className="invoice-head">
            <div>
              <h1>{storeInfo.name}</h1>
              <p>{storeInfo.tagline}</p>
              <p>PH.: {storeInfo.phone}</p>
            </div>
            <div className="invoice-meta">
              <p>
                <strong>Bill To:</strong> {billInfo.billTo || 'Customer'}
              </p>
              <p>
                <strong>No.:</strong> {billInfo.billNumber}
              </p>
              <p>
                <strong>Date:</strong> {dateString}
              </p>
              <p>
                <strong>Time:</strong> {timeString}
        </p>
      </div>
          </header>

          <div className="invoice-table">
            <div className="invoice-row head">
              <span>SN</span>
              <span>Description</span>
              <span>Qty</span>
              <span>Rate</span>
              <span>Amount</span>
            </div>
            {items.length ? (
              items.map((item, index) => (
                <div className="invoice-row" key={item.id}>
                  <span>{index + 1}</span>
                  <span>{item.name}</span>
                  <span>{item.qty}</span>
                  <span>{formatCurrency(item.price)}</span>
                  <span>{formatCurrency(item.price * item.qty)}</span>
                </div>
              ))
            ) : (
              <div className="invoice-row">
                <span>—</span>
                <span>No items added</span>
                <span>0</span>
                <span>{formatCurrency(0)}</span>
                <span>{formatCurrency(0)}</span>
              </div>
            )}
          </div>

          <div className="invoice-summary">
            <div>
              <span>Tot-Qty:</span>
              <strong>{totals.totalQty}</strong>
            </div>
            <div>
              <span>Total:</span>
              <strong>{formatCurrency(totals.grandTotal)}</strong>
            </div>
          </div>

          <div className="invoice-footer">
            <div>
              <span>Dues:</span>
              <strong>{formatCurrency(totals.prevDue)}</strong>
            </div>
            <div>
              <span>Total Amt:</span>
              <strong>{formatCurrency(totals.grandTotal)}</strong>
            </div>
            <div>
              <span>Cash Paid:</span>
              <strong>{formatCurrency(totals.cashPaid)}</strong>
            </div>
            <div>
              <span>Curr Dues:</span>
              <strong>{formatCurrency(totals.currentDue)}</strong>
            </div>
          </div>
          {billInfo.notes && (
            <p className="invoice-notes">{billInfo.notes}</p>
          )}
          <p className="thanks">THANKS FOR VISIT</p>
        </section>
      </main>
    </div>
  )
}

export default App
