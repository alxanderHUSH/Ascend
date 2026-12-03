import { useLiveQuery } from 'dexie-react-hooks'
import { Check, CopyPlus, Plus, ShoppingCart, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Button, Card, cx, IconButton, Input, Note, PageHeader } from '../../components/ui'
import { db, remove, save, uid } from '../../lib/db'
import { GROCERY_CATEGORIES, guessCategory } from '../../lib/nutrition'
import type { GroceryCategory, GroceryItem, GroceryList } from '../../lib/types'

export async function activeList(): Promise<GroceryList> {
  const lists = await db.groceryLists.toArray()
  const active = lists.filter((l) => l.active).sort((a, b) => b.updatedAt - a.updatedAt)[0]
  if (active) return active
  return save<GroceryList>('groceryLists', { id: uid(), name: 'Groceries', items: [], active: true })
}

/** Add items to the active list, merging by food (or by name) and replacing the planned quantity. */
export async function addToGrocery(items: Omit<GroceryItem, 'id' | 'checked'>[]) {
  const list = await activeList()
  const next = [...list.items]
  for (const it of items) {
    const i = next.findIndex((x) => (it.foodId && x.foodId === it.foodId) || x.name.toLowerCase() === it.name.toLowerCase())
    if (i >= 0) next[i] = { ...next[i], qty: it.qty || next[i].qty, checked: false }
    else next.push({ ...it, id: uid(), checked: false })
  }
  await save<GroceryList>('groceryLists', { ...list, items: next })
  return list.name
}

export function GroceryPage() {
  const lists = useLiveQuery(() => db.groceryLists.toArray(), [])
  const myFoods = useLiveQuery(() => db.foods.filter((f) => f.onMyList).toArray(), [])
  const [name, setName] = useState('')
  const [qty, setQty] = useState('')
  const [category, setCategory] = useState<GroceryCategory | ''>('')

  if (!lists || !myFoods) return null
  const active = lists.filter((l) => l.active).sort((a, b) => b.updatedAt - a.updatedAt)[0]
  const saved = lists.filter((l) => l !== active).sort((a, b) => b.updatedAt - a.updatedAt)

  const update = (l: GroceryList, items: GroceryItem[]) => save<GroceryList>('groceryLists', { ...l, items })

  const addItem = async () => {
    if (!name.trim()) return
    const l = active ?? (await activeList())
    await update(l, [...l.items, { id: uid(), name: name.trim(), qty: qty.trim(), category: category || guessCategory(name), checked: false }])
    setName('')
    setQty('')
    setCategory('')
  }

  const newList = async (from?: GroceryList) => {
    for (const l of lists.filter((x) => x.active)) await save<GroceryList>('groceryLists', { ...l, active: false })
    await save<GroceryList>('groceryLists', {
      id: uid(),
      name: from ? from.name : `Groceries ${new Date().toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`,
      items: from ? from.items.map((i) => ({ ...i, id: uid(), checked: false })) : [],
      active: true,
    })
  }

  const left = active?.items.filter((i) => !i.checked).length ?? 0
  const notOnList = myFoods.filter((f) => !active?.items.some((i) => i.foodId === f.id || i.name.toLowerCase() === f.name.toLowerCase()))

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title="Grocery list"
        subtitle={active ? `${left} item${left === 1 ? '' : 's'} left` : 'Build a list by hand or from your meal plan'}
        action={
          <Button onClick={() => newList()}>
            <Plus /> New list
          </Button>
        }
      />

      <Card>
        {active && (
          <input
            aria-label="List name"
            value={active.name}
            onChange={(e) => save<GroceryList>('groceryLists', { ...active, name: e.target.value })}
            className="mb-3 w-full bg-transparent font-display text-lg font-bold outline-none"
          />
        )}
        <form
          className="flex flex-wrap gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            addItem()
          }}
        >
          <Input aria-label="Item" placeholder="Add an item" value={name} onChange={(e) => setName(e.target.value)} className="min-w-40 flex-1" />
          <Input aria-label="Quantity" placeholder="Qty" value={qty} onChange={(e) => setQty(e.target.value)} className="w-24" />
          <select
            aria-label="Aisle"
            value={category}
            onChange={(e) => setCategory(e.target.value as GroceryCategory)}
            className="h-10 rounded-lg border border-line bg-bg-2 px-2 text-sm"
          >
            <option value="">Auto aisle</option>
            {GROCERY_CATEGORIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
          <Button variant="primary" type="submit" disabled={!name.trim()}>
            <Plus /> Add
          </Button>
        </form>
        {notOnList.length > 0 && (
          <div className="mt-3">
            <p className="mb-1.5 text-xs text-text-2">From my food list</p>
            <div className="flex flex-wrap gap-1.5">
              {notOnList.slice(0, 20).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => addToGrocery([{ name: f.name, qty: '', category: f.category, foodId: f.id }])}
                  className="rounded-full border border-line px-3 py-1 text-xs font-semibold text-text-2 hover:border-accent hover:text-text"
                >
                  + {f.name}
                </button>
              ))}
            </div>
          </div>
        )}

        {!active || active.items.length === 0 ? (
          <div className="mt-5 text-center">
            <ShoppingCart className="mx-auto mb-2 size-6 text-accent-ink" />
            <Note>Your list is empty. Add items above, or send a week of planned meals here from the Plan tab.</Note>
          </div>
        ) : (
          <div className="mt-5 flex flex-col gap-4">
            {GROCERY_CATEGORIES.map((c) => {
              const items = active.items.filter((i) => i.category === c)
              if (!items.length) return null
              return (
                <section key={c}>
                  <h3 className="mb-1 text-xs font-bold uppercase tracking-wider text-text-2">{c}</h3>
                  <ul className="divide-y divide-line">
                    {items
                      .sort((a, b) => Number(a.checked) - Number(b.checked))
                      .map((i) => (
                        <li key={i.id} className="flex items-center gap-3 py-1.5">
                          <button
                            type="button"
                            role="checkbox"
                            aria-checked={i.checked}
                            aria-label={i.name}
                            onClick={() => update(active, active.items.map((x) => (x.id === i.id ? { ...x, checked: !x.checked } : x)))}
                            className={cx(
                              'grid size-6 shrink-0 place-items-center rounded-md border-2',
                              i.checked ? 'border-accent bg-accent text-on-accent' : 'border-line',
                            )}
                          >
                            {i.checked && <Check className="size-4" />}
                          </button>
                          <span className={cx('min-w-0 flex-1 truncate text-sm', i.checked && 'text-text-2 line-through')}>{i.name}</span>
                          <input
                            aria-label={`Quantity of ${i.name}`}
                            value={i.qty}
                            placeholder="qty"
                            onChange={(e) => update(active, active.items.map((x) => (x.id === i.id ? { ...x, qty: e.target.value } : x)))}
                            className="w-24 rounded-md border border-transparent bg-transparent px-1.5 py-1 text-right text-sm text-text-2 hover:border-line focus:border-line"
                          />
                          <IconButton label={`Remove ${i.name}`} onClick={() => update(active, active.items.filter((x) => x.id !== i.id))}>
                            <Trash2 />
                          </IconButton>
                        </li>
                      ))}
                  </ul>
                </section>
              )
            })}
            <div className="flex flex-wrap gap-2 border-t border-line pt-3">
              <Button size="sm" variant="ghost" onClick={() => update(active, active.items.filter((i) => !i.checked))} disabled={left === active.items.length}>
                Clear checked
              </Button>
              <Button size="sm" variant="ghost" onClick={() => update(active, active.items.map((i) => ({ ...i, checked: false })))} disabled={left === active.items.length}>
                Uncheck all
              </Button>
            </div>
          </div>
        )}
      </Card>

      {saved.length > 0 && (
        <section className="mt-6">
          <h2 className="mb-2 font-display text-sm font-bold">Saved lists</h2>
          <Card className="!p-0">
            <ul className="divide-y divide-line">
              {saved.map((l) => (
                <li key={l.id} className="flex items-center gap-3 px-4 py-2.5">
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-semibold">{l.name}</div>
                    <div className="truncate text-xs text-text-2">{l.items.length} items · {l.items.slice(0, 5).map((i) => i.name).join(', ')}</div>
                  </div>
                  <Button size="sm" onClick={() => newList(l)}>
                    <CopyPlus /> Use again
                  </Button>
                  <IconButton
                    label={`Delete ${l.name}`}
                    onClick={async () => {
                      if (confirm(`Delete list "${l.name}"?`)) await remove('groceryLists', l.id)
                    }}
                  >
                    <Trash2 />
                  </IconButton>
                </li>
              ))}
            </ul>
          </Card>
        </section>
      )}
    </div>
  )
}
