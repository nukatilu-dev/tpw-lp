"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { createClient } from "@/lib/supabase/client"
import UniversalRenderer from "@/components/templates/universal-renderer"
import { makeGuideContent, mergeGuideContent } from "@/components/templates/template-preview-gallery"
import { toUniversalDocument, type BusinessProfileLayout, type ImageFrameSettings, type TextStyleSettings, type UniversalTheme } from "@/lib/templates/universal"
import { getEnabledTemplateMasterFields, resolveTemplateMaster, type MasterFieldDefinition, type TemplateMasterDefinition } from "@/lib/templates/master"
import { applyThemePreset, resolveThemeKey, THEME_PRESETS, type ThemeKey } from "@/lib/templates/themes"
import type { TemplateKey } from "@/lib/templates/registry"

type Page = { id: string; title: string; slug: string | null; status: string; domain_type: "lp" | "lpf"; content: Record<string, unknown>; rejection_editable_paths?: string[] }
type ActiveField = { path: string; label: string; kind: "text" | "image"; styleKey?: string }
type Props = { userId: string; guide: TemplateKey; theme: ThemeKey; domainType?: "lp" | "lpf"; initialPage?: Page | null; socialLocked?: boolean; lockedSocials?: Record<string, string>; pendingSubmissionCount?: number }
const FEATURE_KEYS: { key: string; label: string }[] = [
  { key: "whatsappMarketing", label: "WhatsApp Marketing" },
]
const MASTER_SCALAR_KINDS = new Set(["text", "textarea", "url", "email", "phone", "number", "image"])
const MASTER_SPECIALIZED_PATHS = new Set([
  "advantages", "services", "products", "categories", "skills", "experiences",
  "education", "projects", "gallery", "photo", "officePhoto", "studioStoryTitle",
  "studioStory", "ctaLabel", "ctaHref",
])
const MASTER_FIELD_SECTIONS = new Set(["contact", "video"])
const SOCIAL_PLATFORM_LABELS: Record<string, string> = {
  facebook: "Facebook", instagram: "Instagram", youtube: "YouTube", tiktok: "TikTok",
  linkedin: "LinkedIn", behance: "Behance", dribbble: "Dribbble", website: "Website",
}
const GUIDE_LABEL: Record<TemplateKey,string> = {
  "business-profile":"TPW Tahu Hejo","personal-cv":"Nadia Putri","digital-menu":"Kedai Sore",
  "product-catalog":"Sawala Botanika","creative-portfolio":"Karsa Studio","gallery-photo":"Galeri Fotografi TPW"
}
const GUIDE_DESCRIPTION: Record<TemplateKey, string> = {
  "business-profile": "Profil usaha, layanan, dan informasi kontak.",
  "personal-cv": "Profil personal, pengalaman, dan portofolio diri.",
  "digital-menu": "Menu digital untuk kedai, restoran, dan kuliner.",
  "product-catalog": "Katalog produk, kategori, foto, dan harga.",
  "creative-portfolio": "Karya, proyek, dan portofolio kreatif.",
  "gallery-photo": "Template galeri fotografi lama.",
}
const GUIDE_KEYS: TemplateKey[] = [
  "business-profile", "personal-cv", "digital-menu", "product-catalog", "creative-portfolio",
]
const DEFAULT_THEMES: Record<TemplateKey, ThemeKey> = {
  "business-profile": "light",
  "personal-cv": "dark",
  "digital-menu": "dark",
  "product-catalog": "light",
  "creative-portfolio": "colorful",
  "gallery-photo": "light",
}
const TEXT_FONT_FAMILIES = [
  "Arial, Helvetica, sans-serif", "Georgia, serif", "Inter, Arial, sans-serif",
  "Lato, Arial, sans-serif", "Merriweather, Georgia, serif", "Nunito, Arial, sans-serif",
  "Oswald, Impact, sans-serif", "Poppins, Arial, sans-serif", "'Playfair Display', Georgia, serif",
  "'Times New Roman', Times, serif", "Verdana, Geneva, sans-serif",
]
const IMAGE_ASPECT_RATIOS = ["1:1", "4:3", "3:2", "16:9", "9:16"]
function colorRgb(value:string):[number,number,number]|null {
  const hex=value.trim().match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i)?.[1]
  if(!hex)return null
  const full=hex.length===3?hex.split("").map(character=>character+character).join(""):hex
  return [0,2,4].map(index=>parseInt(full.slice(index,index+2),16)) as [number,number,number]
}
function contrastRatio(left:string,right:string):number {
  const luminance=(value:string)=>{
    const rgb=colorRgb(value)
    if(!rgb)return 0
    const channels=rgb.map(channel=>channel/255).map(channel=>channel<=0.04045?channel/12.92:((channel+0.055)/1.055)**2.4)
    return 0.2126*channels[0]+0.7152*channels[1]+0.0722*channels[2]
  }
  const first=luminance(left),second=luminance(right)
  return (Math.max(first,second)+0.05)/(Math.min(first,second)+0.05)
}
function readableTextColor(candidate:string,backgrounds:string[]):string {
  const surfaces=backgrounds.length?backgrounds:["#ffffff"]
  const minimum=(color:string)=>Math.min(...surfaces.map(background=>contrastRatio(color,background)))
  if(minimum(candidate)>=4.5)return candidate
  return minimum("#000000")>=minimum("#ffffff")?"#000000":"#ffffff"
}
function slugify(s:string) { return s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,40) }
function isObject(v:unknown): v is Record<string,unknown> { return !!v && typeof v==="object" && !Array.isArray(v) }
function readPathValue(source:unknown,path:string):unknown {
  return path.split(".").reduce<unknown>((value,part)=>{
    if(Array.isArray(value))return value[Number(part)]
    if(isObject(value))return value[part]
    return undefined
  },source)
}
async function optimizeImage(file: File): Promise<File> {
  if (typeof createImageBitmap !== "function") return file
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, 1920 / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement("canvas")
  canvas.width = Math.max(1, Math.round(bitmap.width * scale))
  canvas.height = Math.max(1, Math.round(bitmap.height * scale))
  const context = canvas.getContext("2d")
  if (!context) {
    bitmap.close()
    return file
  }
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", 0.82))
  if (!blob || blob.size >= file.size) return file
  const baseName = file.name.replace(/\.[^.]+$/, "") || "image"
  return new File([blob], `${baseName}.webp`, { type: "image/webp", lastModified: file.lastModified })
}
function ExperienceManager({value,onChange}:{value:unknown;onChange:(value:unknown)=>void}) {
  const items=Array.isArray(value)?value as Record<string,unknown>[]:[]
  const [editingIndex,setEditingIndex]=useState<number|null>(null)
  return <section className="ue-bp-manager" aria-label="Pengalaman"><div className="ue-bp-manager-heading"><div><strong>Pengalaman</strong><p>Peran, organisasi, periode, dan kontribusi.</p></div><span>{items.length} pengalaman</span></div><div className="ue-bp-card-list">{items.map((item,index)=><article className="ue-bp-item-card" key={index}><div className="ue-bp-item-summary is-text-only"><div className="ue-bp-item-copy"><strong>Pengalaman {index+1}</strong><span>{String(item.position||"Tanpa posisi")}</span><p>{String(item.company||"")}{item.company&&item.period?" · ":""}{String(item.period||"")}</p><p>{String(item.description||"Belum ada kontribusi")}</p></div><div className="ue-bp-card-actions"><button type="button" aria-expanded={editingIndex===index} onClick={()=>setEditingIndex(editingIndex===index?null:index)}>{editingIndex===index?"Tutup":"Edit"}</button><button type="button" className="is-danger" onClick={()=>{if(window.confirm(`Hapus pengalaman ${index+1}?`)){onChange(items.filter((_,itemIndex)=>itemIndex!==index));setEditingIndex(null)}}}>Hapus</button></div></div>{editingIndex===index&&<div className="ue-bp-item-fields"><label>Posisi<input value={String(item.position??"")} onChange={e=>{const copy=[...items];copy[index]={...item,position:e.target.value};onChange(copy)}}/></label><label>Perusahaan<input value={String(item.company??"")} onChange={e=>{const copy=[...items];copy[index]={...item,company:e.target.value};onChange(copy)}}/></label><label>Periode<input value={String(item.period??"")} onChange={e=>{const copy=[...items];copy[index]={...item,period:e.target.value};onChange(copy)}}/></label><label className="is-wide">Kontribusi<textarea rows={3} value={String(item.description??"")} onChange={e=>{const copy=[...items];copy[index]={...item,description:e.target.value};onChange(copy)}}/></label></div>}</article>)}</div><button type="button" className="ue-bp-add" onClick={()=>{const nextIndex=items.length;onChange([...items,{position:"Posisi baru",company:"Nama perusahaan",period:"2026 - Sekarang",description:"Deskripsi kontribusi"}]);setEditingIndex(nextIndex)}}>＋ Tambah pengalaman</button></section>
}
function EducationManager({value,onChange}:{value:unknown;onChange:(value:unknown)=>void}) {
  const items=Array.isArray(value)?value as Record<string,unknown>[]:[]
  const [editingIndex,setEditingIndex]=useState<number|null>(null)
  return <section className="ue-bp-manager" aria-label="Pendidikan"><div className="ue-bp-manager-heading"><div><strong>Pendidikan</strong><p>Institusi, jenjang, dan periode studi.</p></div><span>{items.length} pendidikan</span></div><div className="ue-bp-card-list">{items.map((item,index)=><article className="ue-bp-item-card" key={index}><div className="ue-bp-item-summary is-text-only"><div className="ue-bp-item-copy"><strong>Pendidikan {index+1}</strong><span>{String(item.institution||"Tanpa institusi")}</span><p>{String(item.degree||"")}{item.degree&&item.period?" · ":""}{String(item.period||"")}</p></div><div className="ue-bp-card-actions"><button type="button" aria-expanded={editingIndex===index} onClick={()=>setEditingIndex(editingIndex===index?null:index)}>{editingIndex===index?"Tutup":"Edit"}</button><button type="button" className="is-danger" onClick={()=>{if(window.confirm(`Hapus pendidikan ${index+1}?`)){onChange(items.filter((_,itemIndex)=>itemIndex!==index));setEditingIndex(null)}}}>Hapus</button></div></div>{editingIndex===index&&<div className="ue-bp-item-fields"><label>Institusi<input value={String(item.institution??"")} onChange={e=>{const copy=[...items];copy[index]={...item,institution:e.target.value};onChange(copy)}}/></label><label>Jenjang<input value={String(item.degree??"")} onChange={e=>{const copy=[...items];copy[index]={...item,degree:e.target.value};onChange(copy)}}/></label><label>Periode<input value={String(item.period??"")} onChange={e=>{const copy=[...items];copy[index]={...item,period:e.target.value};onChange(copy)}}/></label></div>}</article>)}</div><button type="button" className="ue-bp-add" onClick={()=>{const nextIndex=items.length;onChange([...items,{institution:"Nama institusi",degree:"Jenjang atau program",period:"2020 - 2024"}]);setEditingIndex(nextIndex)}}>＋ Tambah pendidikan</button></section>
}
function ServicesManager({value,onChange,onPickImage}:{value:unknown;onChange:(value:unknown)=>void;onPickImage:(path:string,label:string)=>void}) {
  const items=Array.isArray(value)?value as Record<string,unknown>[]:[]
  const [editingIndex,setEditingIndex]=useState<number|null>(null)
  return <section className="ue-bp-manager" aria-label="Layanan usaha">
    <div className="ue-bp-manager-heading"><div><strong>Layanan Usaha</strong><p>Jelaskan layanan dan pilih foto pendukung.</p></div><span>{items.length} layanan</span></div>
    <div className="ue-bp-card-list">
      {items.map((item,index)=><article key={index} className="ue-bp-item-card">
        <div className="ue-bp-item-summary">
          <button type="button" className="ue-bp-thumbnail" aria-label={`${item.image?"Ganti":"Pilih"} foto layanan ${index+1}`} onClick={()=>onPickImage(`services.${index}.image`,`Foto layanan ${index+1}`)}>
            {typeof item.image === "string" && item.image ? <img src={item.image} alt={`Layanan ${index+1}`}/> : <span>＋ Foto</span>}
          </button>
          <div className="ue-bp-item-copy"><strong>Layanan {index+1}</strong><span>{String(item.title||"Tanpa nama")}</span><p>{String(item.description||"Belum ada deskripsi")}</p></div>
          <div className="ue-bp-card-actions"><button type="button" aria-expanded={editingIndex===index} onClick={()=>setEditingIndex(editingIndex===index?null:index)}>{editingIndex===index?"Tutup":"Edit"}</button><button type="button" className="is-danger" onClick={()=>{if(window.confirm(`Hapus layanan ${index+1}?`)){onChange(items.filter((_,itemIndex)=>itemIndex!==index));setEditingIndex(null)}}}>Hapus</button></div>
        </div>
        {editingIndex===index && <div className="ue-bp-item-fields"><label>Nama layanan<input value={String(item.title??"")} onChange={e=>{const copy=[...items];copy[index]={...item,title:e.target.value};onChange(copy)}}/></label><label className="is-wide">Deskripsi<textarea rows={3} value={String(item.description??"")} onChange={e=>{const copy=[...items];copy[index]={...item,description:e.target.value};onChange(copy)}}/></label></div>}
      </article>)}
    </div>
    <button type="button" className="ue-bp-add" onClick={()=>{const nextIndex=items.length;onChange([...items,{title:"Layanan baru",description:"Deskripsi layanan",image:""}]);setEditingIndex(nextIndex)}}>＋ Tambah layanan</button>
  </section>
}
function AdvantagesManager({value,onChange,title="Keunggulan Usaha"}:{value:unknown;onChange:(value:unknown)=>void;title?:string}) {
  const items=Array.isArray(value)?value as Record<string,unknown>[]:[]
  const [editingIndex,setEditingIndex]=useState<number|null>(null)
  return <section className="ue-bp-manager" aria-label="Keunggulan usaha">
    <div className="ue-bp-manager-heading"><div><strong>{title}</strong><p>Tulis alasan pelanggan memilih usaha.</p></div><span>{items.length} keunggulan</span></div>
    <div className="ue-bp-card-list">
      {items.map((item,index)=><article key={index} className="ue-bp-item-card">
        <div className="ue-bp-item-summary"><div className="ue-bp-item-copy"><strong>Keunggulan {index+1}</strong><span>{String(item.title||"Tanpa judul")}</span><p>{String(item.description||"Belum ada deskripsi")}</p></div><div className="ue-bp-card-actions"><button type="button" aria-expanded={editingIndex===index} onClick={()=>setEditingIndex(editingIndex===index?null:index)}>{editingIndex===index?"Tutup":"Edit"}</button><button type="button" className="is-danger" onClick={()=>{if(window.confirm(`Hapus keunggulan ${index+1}?`)){onChange(items.filter((_,itemIndex)=>itemIndex!==index));setEditingIndex(null)}}}>Hapus</button></div></div>
        {editingIndex===index && <div className="ue-bp-item-fields"><label>Judul<input value={String(item.title??"")} onChange={e=>{const copy=[...items];copy[index]={...item,title:e.target.value};onChange(copy)}}/></label><label className="is-wide">Deskripsi<textarea rows={3} value={String(item.description??"")} onChange={e=>{const copy=[...items];copy[index]={...item,description:e.target.value};onChange(copy)}}/></label></div>}
      </article>)}
    </div>
    <button type="button" className="ue-bp-add" onClick={()=>{const nextIndex=items.length;onChange([...items,{title:"Keunggulan baru",description:"Deskripsi keunggulan"}]);setEditingIndex(nextIndex)}}>＋ Tambah keunggulan</button>
  </section>
}
function ProductsManager({value,onChange,onPickImage,title="Produk Usaha",showFeatured=false,categoryOptions=[]}:{value:unknown;onChange:(value:unknown)=>void;onPickImage:(path:string,label:string)=>void;title?:string;showFeatured?:boolean;categoryOptions?:string[]}) {
  const items=Array.isArray(value)?value as Record<string,unknown>[]:[]
  const [editingIndex,setEditingIndex]=useState<number|null>(null)
  return <section className="ue-bp-manager" aria-label="Produk usaha">
    <div className="ue-bp-manager-heading"><div><strong>{title}</strong><p>Nama, harga, kategori, deskripsi, dan foto produk.</p></div><span>{items.length} produk</span></div>
    <div className="ue-bp-card-list">
      {items.map((item,index)=><article key={index} className="ue-bp-item-card">
        <div className="ue-bp-item-summary">
          <button type="button" className="ue-bp-thumbnail" aria-label={`${item.image?"Ganti":"Pilih"} foto produk ${index+1}`} onClick={()=>onPickImage(`products.${index}.image`,`Foto produk ${index+1}`)}>
            {typeof item.image === "string" && item.image ? <img src={item.image} alt={`Produk ${index+1}`}/> : <span>＋ Foto</span>}
          </button>
          <div className="ue-bp-item-copy"><strong>Produk {index+1}</strong><span>{String(item.name||"Tanpa nama")}</span><p>{String(item.category||"Tanpa kategori")} · {new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:0}).format(Number(item.price)||0)}</p><p>{String(item.description||"Belum ada deskripsi")}</p>{showFeatured&&item.featured===true&&<small className="ue-menu-featured">Rekomendasi</small>}</div>
          <div className="ue-bp-card-actions"><button type="button" aria-expanded={editingIndex===index} onClick={()=>setEditingIndex(editingIndex===index?null:index)}>{editingIndex===index?"Tutup":"Edit"}</button><button type="button" className="is-danger" onClick={()=>{if(window.confirm(`Hapus produk ${index+1}?`)){onChange(items.filter((_,itemIndex)=>itemIndex!==index));setEditingIndex(null)}}}>Hapus</button></div>
        </div>
        {editingIndex===index && <div className="ue-bp-item-fields"><label>Nama produk<input value={String(item.name??"")} onChange={e=>{const copy=[...items];copy[index]={...item,name:e.target.value};onChange(copy)}}/></label><label>Harga<input type="number" value={Number(item.price??0)} onChange={e=>{const copy=[...items];copy[index]={...item,price:Number(e.target.value)};onChange(copy)}}/></label><label>Kategori{categoryOptions.length?<select value={String(item.category??"")} onChange={e=>{const copy=[...items];copy[index]={...item,category:e.target.value};onChange(copy)}}>{!categoryOptions.includes(String(item.category??""))&&<option value={String(item.category??"")}>{String(item.category||"Pilih kategori")}</option>}{categoryOptions.map((category,index)=><option key={`${category}-${index}`} value={category}>{category}</option>)}</select>:<input value={String(item.category??"")} onChange={e=>{const copy=[...items];copy[index]={...item,category:e.target.value};onChange(copy)}}/>}</label><label className="is-wide">Deskripsi<textarea rows={3} value={String(item.description??"")} onChange={e=>{const copy=[...items];copy[index]={...item,description:e.target.value};onChange(copy)}}/></label>{showFeatured&&<label className="ue-menu-feature-toggle"><input type="checkbox" checked={item.featured===true} onChange={e=>{const copy=[...items];copy[index]={...item,featured:e.target.checked};onChange(copy)}}/> Produk rekomendasi</label>}</div>}
      </article>)}
    </div>
    <button type="button" className="ue-bp-add" onClick={()=>{const nextIndex=items.length;onChange([...items,{name:"Produk baru",description:"Deskripsi produk",price:0,category:categoryOptions[0]||"Produk",image:"",...(showFeatured?{featured:false}:{})}]);setEditingIndex(nextIndex)}}>＋ Tambah produk</button>
  </section>
}
function MenuManager({value,onChange,onPickImage}:{value:unknown;onChange:(value:unknown)=>void;onPickImage:(path:string,label:string)=>void}) {
  const categories=Array.isArray(value)?value as Record<string,unknown>[]:[]
  const [editingCategory,setEditingCategory]=useState<number|null>(null)
  const [editingItem,setEditingItem]=useState<string|null>(null)
  function updateCategory(index:number,patch:Record<string,unknown>) {
    onChange(categories.map((category,itemIndex)=>itemIndex===index?{...category,...patch}:category))
  }
  function updateMenuItem(categoryIndex:number,itemIndex:number,patch:Record<string,unknown>) {
    const category=categories[categoryIndex]??{}
    const items=Array.isArray(category.items)?category.items as Record<string,unknown>[]:[]
    updateCategory(categoryIndex,{items:items.map((item,index)=>index===itemIndex?{...item,...patch}:item)})
  }
  return <section className="ue-bp-manager ue-menu-manager" aria-label="Kategori dan menu">
    <div className="ue-bp-manager-heading"><div><strong>Kategori dan Menu</strong><p>Kelompokkan menu, harga, foto, dan penanda favorit.</p></div><span>{categories.length} kategori</span></div>
    <div className="ue-menu-category-list">
      {categories.map((category,categoryIndex)=>{
        const items=Array.isArray(category.items)?category.items as Record<string,unknown>[]:[]
        const categoryOpen=editingCategory===categoryIndex
        return <article className="ue-menu-category-card" key={categoryIndex}>
          <div className="ue-menu-category-heading"><div><strong>Kategori {categoryIndex+1}</strong><span>{String(category.name||"Tanpa nama")}</span></div><div className="ue-bp-card-actions"><button type="button" aria-expanded={categoryOpen} onClick={()=>setEditingCategory(categoryOpen?null:categoryIndex)}>{categoryOpen?"Tutup":"Edit kategori"}</button><button type="button" className="is-danger" onClick={()=>{if(window.confirm(`Hapus kategori ${categoryIndex+1} beserta semua itemnya?`)){onChange(categories.filter((_,index)=>index!==categoryIndex));setEditingCategory(null);setEditingItem(null)}}}>Hapus</button></div></div>
          {categoryOpen&&<div className="ue-bp-item-fields"><label>Nama kategori<input value={String(category.name??"")} onChange={event=>updateCategory(categoryIndex,{name:event.target.value})}/></label></div>}
          <div className="ue-menu-items-list">
            {items.map((item,itemIndex)=>{
              const editKey=`${categoryIndex}:${itemIndex}`
              const itemOpen=editingItem===editKey
              return <article className="ue-bp-item-card" key={itemIndex}>
                <div className="ue-bp-item-summary">
                  <button type="button" className="ue-bp-thumbnail" aria-label={`${item.image?"Ganti":"Pilih"} foto menu ${itemIndex+1}`} onClick={()=>onPickImage(`categories.${categoryIndex}.items.${itemIndex}.image`,`Foto menu ${itemIndex+1}`)}>{typeof item.image==="string"&&item.image?<img src={item.image} alt={`Menu ${itemIndex+1}`}/>:<span>＋ Foto</span>}</button>
                  <div className="ue-bp-item-copy ue-menu-editor-copy"><strong>Menu {itemIndex+1}</strong><div className="ue-menu-editor-title-row"><span>{String(item.name||"Tanpa nama")}</span><p className="ue-menu-editor-price">{new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:0}).format(Number(item.price)||0)}</p></div><p className="ue-menu-editor-description">{String(item.description||"Belum ada deskripsi")}</p>{item.featured===true&&<small className="ue-menu-featured">Favorit</small>}</div>
                  <div className="ue-bp-card-actions"><button type="button" aria-expanded={itemOpen} onClick={()=>setEditingItem(itemOpen?null:editKey)}>{itemOpen?"Tutup":"Edit"}</button><button type="button" className="is-danger" onClick={()=>{if(window.confirm(`Hapus menu ${itemIndex+1}?`)){updateCategory(categoryIndex,{items:items.filter((_,index)=>index!==itemIndex)});setEditingItem(null)}}}>Hapus</button></div>
                </div>
                {itemOpen&&<div className="ue-bp-item-fields"><label>Nama menu<input value={String(item.name??"")} onChange={event=>updateMenuItem(categoryIndex,itemIndex,{name:event.target.value})}/></label><label>Harga<input type="number" value={Number(item.price??0)} onChange={event=>updateMenuItem(categoryIndex,itemIndex,{price:Number(event.target.value)})}/></label><label className="is-wide">Deskripsi<textarea rows={3} value={String(item.description??"")} onChange={event=>updateMenuItem(categoryIndex,itemIndex,{description:event.target.value})}/></label><label className="ue-menu-feature-toggle"><input type="checkbox" checked={item.featured===true} onChange={event=>updateMenuItem(categoryIndex,itemIndex,{featured:event.target.checked})}/> Menu favorit</label></div>}
              </article>
            })}
          </div>
          <button type="button" className="ue-bp-add" onClick={()=>{const nextIndex=items.length;updateCategory(categoryIndex,{items:[...items,{name:"Menu baru",description:"Deskripsi menu",price:0,image:"",featured:false}]});setEditingItem(`${categoryIndex}:${nextIndex}`)}}>＋ Tambah menu</button>
        </article>
      })}
    </div>
    <button type="button" className="ue-bp-add" onClick={()=>{const nextIndex=categories.length;onChange([...categories,{name:"Kategori baru",items:[]}]);setEditingCategory(nextIndex)}}>＋ Tambah kategori</button>
  </section>
}
function StringListManager({value,onChange,title,description,itemLabel,addLabel}:{value:unknown;onChange:(value:unknown)=>void;title:string;description:string;itemLabel:string;addLabel:string}) {
  const items=Array.isArray(value)?value.map((item)=>String(item??"")):[]
  const [editingIndex,setEditingIndex]=useState<number|null>(null)
  return <section className="ue-bp-manager" aria-label={title}>
    <div className="ue-bp-manager-heading"><div><strong>{title}</strong><p>{description}</p></div><span>{items.length} item</span></div>
    <div className="ue-bp-card-list">
      {items.map((item,index)=><article className="ue-bp-item-card" key={index}><div className="ue-bp-item-summary is-text-only"><div className="ue-bp-item-copy"><strong>{itemLabel} {index+1}</strong><span>{item||`Belum ada ${itemLabel.toLowerCase()}`}</span></div><div className="ue-bp-card-actions"><button type="button" aria-expanded={editingIndex===index} onClick={()=>setEditingIndex(editingIndex===index?null:index)}>{editingIndex===index?"Tutup":"Edit"}</button><button type="button" className="is-danger" onClick={()=>{if(window.confirm(`Hapus ${itemLabel.toLowerCase()} ${index+1}?`)){onChange(items.filter((_,itemIndex)=>itemIndex!==index));setEditingIndex(null)}}}>Hapus</button></div></div>{editingIndex===index&&<div className="ue-bp-item-fields"><label>{itemLabel}<input value={item} onChange={event=>{const copy=[...items];copy[index]=event.target.value;onChange(copy)}}/></label></div>}</article>)}
    </div>
    <button type="button" className="ue-bp-add" onClick={()=>{const nextIndex=items.length;onChange([...items,`Nama ${itemLabel.toLowerCase()} baru`]);setEditingIndex(nextIndex)}}>＋ {addLabel}</button>
  </section>
}
function ProjectsManager({value,onChange,onPickImage,title="Karya dan Proyek"}:{value:unknown;onChange:(value:unknown)=>void;onPickImage:(path:string,label:string)=>void;title?:string}) {
  const items=Array.isArray(value)?value as Record<string,unknown>[]:[]
  const [editingIndex,setEditingIndex]=useState<number|null>(null)
  return <section className="ue-bp-manager" aria-label={title}>
    <div className="ue-bp-manager-heading"><div><strong>{title}</strong><p>Judul, bidang, cerita, dan visual karya.</p></div><span>{items.length} proyek</span></div>
    <div className="ue-bp-card-list">{items.map((item,index)=><article className="ue-bp-item-card" key={index}><div className="ue-bp-item-summary">
      <button type="button" className="ue-bp-thumbnail" aria-label={`${item.image?"Ganti":"Pilih"} gambar proyek ${index+1}`} onClick={()=>onPickImage(`projects.${index}.image`,`Gambar proyek ${index+1}`)}>{typeof item.image==="string"&&item.image?<img src={item.image} alt={`Proyek ${index+1}`}/>:<span>＋ Gambar</span>}</button>
      <div className="ue-bp-item-copy"><strong>Proyek {index+1}</strong><span>{String(item.title||"Tanpa judul")}</span><p>{String(item.category||"Tanpa bidang")}</p><p>{String(item.description||"Belum ada ringkasan")}</p></div>
      <div className="ue-bp-card-actions"><button type="button" aria-expanded={editingIndex===index} onClick={()=>setEditingIndex(editingIndex===index?null:index)}>{editingIndex===index?"Tutup":"Edit"}</button><button type="button" className="is-danger" onClick={()=>{if(window.confirm(`Hapus proyek ${index+1}?`)){onChange(items.filter((_,itemIndex)=>itemIndex!==index));setEditingIndex(null)}}}>Hapus</button></div>
    </div>{editingIndex===index&&<div className="ue-bp-item-fields"><label>Judul proyek<input value={String(item.title??"")} onChange={event=>{const copy=[...items];copy[index]={...item,title:event.target.value};onChange(copy)}}/></label><label>Bidang<input value={String(item.category??"")} onChange={event=>{const copy=[...items];copy[index]={...item,category:event.target.value};onChange(copy)}}/></label><label className="is-wide">Deskripsi<textarea rows={3} value={String(item.description??"")} onChange={event=>{const copy=[...items];copy[index]={...item,description:event.target.value};onChange(copy)}}/></label></div>}</article>)}</div>
    <button type="button" className="ue-bp-add" onClick={()=>{const nextIndex=items.length;onChange([...items,{title:"Proyek baru",category:"Bidang proyek",description:"Deskripsi proyek",image:""}]);setEditingIndex(nextIndex)}}>＋ Tambah proyek</button>
  </section>
}
function CvImagesManager({photo,officePhoto,onPickImage,enabledPaths}:{photo:unknown;officePhoto:unknown;onPickImage:(path:string,label:string)=>void;enabledPaths:string[]}) {
  const images=[{path:"photo",label:"Foto profil",value:photo,square:true},{path:"officePhoto",label:"Foto aktivitas profesional",value:officePhoto,square:false}]
  const visibleImages=images.filter(image=>enabledPaths.includes(image.path))
  if(!visibleImages.length)return null
  return <section className="ue-bp-manager" aria-label="Foto profil dan aktivitas"><div className="ue-bp-manager-heading"><div><strong>Foto Profil dan Aktivitas</strong><p>Pilih gambar untuk profil dan bagian pembuka CV.</p></div></div><div className="ue-bp-card-list">{visibleImages.map(({path,label,value,square})=><article className="ue-bp-item-card" key={path}><div className="ue-bp-item-summary"><button type="button" className={`ue-bp-thumbnail${square?" is-square":""}`} aria-label={`${value?"Ganti":"Pilih"} ${label.toLowerCase()}`} onClick={()=>onPickImage(path,label)}>{typeof value==="string"&&value?<img src={value} alt={label}/>:<span>＋ Pilih foto</span>}</button><div className="ue-bp-item-copy"><strong>{label}</strong><p>{value?"Gambar tersedia":"Belum ada gambar"}</p></div><div className="ue-bp-card-actions"><button type="button" onClick={()=>onPickImage(path,label)}>{value?"Ganti":"Pilih"}</button></div></div></article>)}</div></section>
}
export default function UniversalEditor({userId,guide,theme,domainType="lp",initialPage=null,socialLocked=false,lockedSocials={},pendingSubmissionCount=0}:Props) {
  const canSubmitPage = !initialPage || ["draft", "rejected", "taken_down"].includes(initialPage.status)
  const isRepairMode = initialPage?.status === "rejected"
  const repairablePaths = initialPage?.rejection_editable_paths ?? []
  const submissionLimitReached = pendingSubmissionCount >= 3
  const router=useRouter()
  const defaults=useMemo(()=>makeGuideContent(guide),[guide])
  const [selectedGuide, setSelectedGuide] = useState<TemplateKey>(guide)
  const [content,setContent]=useState<Record<string,unknown>>(()=>initialPage?.content ?? defaults)
  const [masterDefinition,setMasterDefinition]=useState<TemplateMasterDefinition>(()=>resolveTemplateMaster(guide,initialPage?.content.masterDefinition))
  const features = isObject(content.features) ? content.features as Record<string, boolean> : {}
  const featureOn = (key: string) => features[key] !== false
  const socialData = isObject(content.social) ? content.social : {}
  const isSocialLocked = (platform: string) => socialLocked && Object.keys(lockedSocials).some((key) => key.toLowerCase() === platform)
  const [title,setTitle]=useState(initialPage?.title ?? GUIDE_LABEL[guide])
  const [slug,setSlug]=useState(initialPage?.slug ?? slugify(GUIDE_LABEL[guide]))
  const [pageId,setPageId]=useState(initialPage?.id ?? "")
  const savedMeta = isObject(initialPage?.content?._tpw) ? initialPage?.content?._tpw as Record<string, unknown> : {}
  const savedTextStyles = isObject(savedMeta.textStyles) ? savedMeta.textStyles as Record<string, TextStyleSettings> : {}
  const savedThemeKey = typeof savedMeta.themeKey === "string" ? savedMeta.themeKey : theme
  const legacyThemeKeys = ["botanical", "editorial", "coffeehouse", "showcase", "expedition"]
  const [themeKey,setThemeKey]=useState<ThemeKey>(resolveThemeKey(savedThemeKey))
  const [themeOverrides,setThemeOverrides]=useState<UniversalTheme>(() =>
    !legacyThemeKeys.includes(savedThemeKey) && isObject(savedMeta.theme) ? savedMeta.theme as UniversalTheme : {}
  )
  const [businessProfileLayout,setBusinessProfileLayout]=useState<BusinessProfileLayout>(() => {
    const value = savedMeta.businessProfileLayout
    return value === "clean-business" || value === "modern-teal" || value === "corporate-dark" ? value : "corporate-dark"
  })
  const [notice,setNotice]=useState("")
  const [workspaceTab,setWorkspaceTab]=useState<"theme"|"content"|"gallery"|"media">("content")
  const [workspaceVisible,setWorkspaceVisible]=useState(true)
  const workspaceTimer=useRef<ReturnType<typeof setTimeout>|null>(null)
  const [activeField,setActiveField]=useState<ActiveField|null>(null)
  const [textStyles,setTextStyles]=useState<Record<string,TextStyleSettings>>(savedTextStyles)
  const [textStyleDraft,setTextStyleDraft]=useState<TextStyleSettings|null>(null)
  const imageInputRef=useRef<HTMLInputElement>(null)
  const [pendingImage,setPendingImage]=useState<File|null>(null)
  const [imagePreviewUrl,setImagePreviewUrl]=useState("")
  const [imageEditorSettings,setImageEditorSettings]=useState<ImageFrameSettings|null>(null)
  const savedFrames = isObject(savedMeta.imageFrames) ? savedMeta.imageFrames as Record<string,ImageFrameSettings> : {}
  const [imageFrames,setImageFrames]=useState<Record<string,ImageFrameSettings>>(savedFrames)
  const [busy,setBusy]=useState(false)
  const [guideLoading,setGuideLoading]=useState(false)
  useEffect(()=>{
    if(!workspaceVisible || activeField || pendingImage || busy) return
    const reset=()=>{
      if(workspaceTimer.current) clearTimeout(workspaceTimer.current)
      workspaceTimer.current=setTimeout(()=>setWorkspaceVisible(false),10000)
    }
    const events:[keyof WindowEventMap,EventListener][]=[
      ["pointerdown",reset],["keydown",reset],["touchstart",reset],["wheel",reset]
    ]
    events.forEach(([name,fn])=>window.addEventListener(name,fn,{passive:true}))
    reset()
    return ()=>{
      if(workspaceTimer.current) clearTimeout(workspaceTimer.current)
      events.forEach(([name,fn])=>window.removeEventListener(name,fn))
    }
  },[workspaceVisible,activeField,pendingImage,busy,workspaceTab])
  const document=useMemo(()=>{
    const doc=toUniversalDocument(selectedGuide,content,masterDefinition)
    doc.themeKey=themeKey
    doc.theme={...applyThemePreset(themeKey,doc.theme),...themeOverrides}
    doc.businessProfileLayout=businessProfileLayout
    doc.imageFrames={...imageFrames,...(activeField?.kind==="image"&&imageEditorSettings?{[activeField.path]:imageEditorSettings}:{})}
    doc.textStyles={...textStyles,...(activeField?.kind==="text"&&activeField.styleKey&&textStyleDraft?{[activeField.styleKey]:textStyleDraft}:{})}
    return doc
  },[selectedGuide,content,masterDefinition,themeKey,themeOverrides,imageFrames,imageEditorSettings,textStyles,textStyleDraft,activeField,businessProfileLayout])
  async function loadGuideFromDatabase(nextGuide: TemplateKey) {
    const supabase = createClient()
    const { data, error } = await supabase
      .from("template_guides")
      .select("content,theme_key")
      .eq("template_key", nextGuide)
      .maybeSingle()
    if (error) throw error
    const savedGuide = isObject(data?.content) ? data.content as Record<string, unknown> : {}
    const guideContent = mergeGuideContent(makeGuideContent(nextGuide), savedGuide)
    const guideMaster = resolveTemplateMaster(nextGuide, savedGuide.masterDefinition)
    const resolvedTheme = resolveThemeKey(data?.theme_key)
    const guideTheme = resolvedTheme === "custom" ? DEFAULT_THEMES[nextGuide] : resolvedTheme
    return { content: guideContent, theme: guideTheme, master: guideMaster, fromDatabase: typeof savedGuide.masterTemplateVersion === "number" && savedGuide.masterTemplateVersion >= 3 }
  }

  useEffect(() => {
    let active = true
    setGuideLoading(true)
    loadGuideFromDatabase(guide)
      .then((result) => {
        if (!active) return
        setMasterDefinition(result.master)
        if (!initialPage) {
          setContent(result.content)
          setThemeKey(result.theme)
        }
        if (result.fromDatabase) setNotice(`Master Guide ${GUIDE_LABEL[guide]} dimuat dari database.`)
      })
      .catch((error) => {
        if (active && !initialPage) setNotice(`Guide database belum dapat dibaca; memakai contoh lokal. ${error instanceof Error ? error.message : ""}`)
      })
      .finally(() => { if (active) setGuideLoading(false) })
    return () => { active = false }
  // Initial guide is loaded once; category changes are handled by chooseGuide.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // LPF members cannot change or remove verified social links (Master Spec C5/J1).
  useEffect(() => {
    if (!socialLocked) return
    const entries = Object.entries(lockedSocials).filter(([, value]) => value)
    if (!entries.length) return
    setContent((current) => {
      const currentSocial = isObject(current.social) ? current.social as Record<string, unknown> : {}
      let changed = false
      const nextSocial = { ...currentSocial }
      for (const [key, value] of entries) {
        const platform = key.toLowerCase()
        if (nextSocial[platform] !== value) {
          nextSocial[platform] = value
          changed = true
        }
      }
      return changed ? { ...current, social: nextSocial } : current
    })
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [socialLocked])

  async function chooseGuide(nextGuide: TemplateKey) {
    if (isRepairMode || nextGuide === selectedGuide || guideLoading || busy) return
    if (initialPage && !window.confirm("Mengganti jenis website akan mengganti struktur dan konten dengan Master Guide kategori baru. Lanjutkan?")) return
    setGuideLoading(true)
    setNotice(`Memuat Master Guide ${GUIDE_LABEL[nextGuide]}...`)
    try {
      const result = await loadGuideFromDatabase(nextGuide)
      setSelectedGuide(nextGuide)
      setContent(result.content)
      setMasterDefinition(result.master)
      setTitle(GUIDE_LABEL[nextGuide])
      setThemeKey(result.theme)
      setThemeOverrides({})
      const guideMeta=isObject(result.content._tpw)?result.content._tpw:{}
      setTextStyles(isObject(guideMeta.textStyles)?guideMeta.textStyles as Record<string,TextStyleSettings>:{})
      setImageFrames(isObject(guideMeta.imageFrames)?guideMeta.imageFrames as Record<string,ImageFrameSettings>:{})
      setActiveField(null)
      setTextStyleDraft(null)
      setImageEditorSettings(null)
      setNotice(result.fromDatabase
        ? `Master Guide ${GUIDE_LABEL[nextGuide]} dimuat dari database.`
        : `Guide database belum diisi; contoh bawaan digunakan untuk ${GUIDE_LABEL[nextGuide]}.`)
    } catch (error) {
      setNotice(error instanceof Error ? `Gagal memuat Master Guide: ${error.message}` : "Gagal memuat Master Guide.")
    } finally {
      setGuideLoading(false)
    }
  }
  function canEditPath(path:string) {
    return !isRepairMode || repairablePaths.some((allowedPath) =>
      path === allowedPath || path.startsWith(`${allowedPath}.`)
    )
  }
  function update(key:string,value:unknown){
    if(!canEditPath(key))return
    setContent(current=>({...current,[key]:value}))
  }
  function readPath(path:string): unknown {
    return path.split(".").reduce<unknown>((value, part) => {
      if (Array.isArray(value)) return value[Number(part)]
      if (isObject(value)) return value[part]
      return undefined
    }, content)
  }
  function masterSectionEnabled(sectionId:string) {
    return masterDefinition.layout.sections.find(section=>section.id===sectionId)?.enabled ?? true
  }
  const enabledMasterFields = getEnabledTemplateMasterFields(masterDefinition)
    .filter(field => canEditPath(field.path))
  function masterField(path:string) {
    return enabledMasterFields.find(field=>field.path===path)
  }
  function masterHasField(path:string) {
    return !!masterField(path)
  }
  const masterContentFields = enabledMasterFields.filter(field=>
    MASTER_SCALAR_KINDS.has(field.kind)
    && !MASTER_SPECIALIZED_PATHS.has(field.path)
    && !MASTER_FIELD_SECTIONS.has(field.section)
  )
  function renderMasterField(field:MasterFieldDefinition,path=field.path) {
    const value=readPath(path)
    const description=field.description&&<small>{field.description}</small>
    if(field.kind==="image") return <label className="ue-master-image-field" key={path}>{field.label}
      <button type="button" className="ue-bp-thumbnail" onClick={()=>openImageEditor(path,field.label)}>{typeof value==="string"&&value?<img src={value} alt={field.label}/>:<span>＋ Pilih gambar</span>}</button>
      {description}
    </label>
    if(field.kind==="textarea") return <label className="is-wide" key={path}>{field.label}<textarea rows={3} value={String(value??"")} onChange={event=>updatePath(path,event.target.value)}/>{description}</label>
    const inputType=field.kind==="url"?"url":field.kind==="email"?"email":field.kind==="number"?"number":"text"
    return <label key={path}>{field.label}<input type={inputType} value={String(value??"")} onChange={event=>updatePath(path,field.kind==="number"?Number(event.target.value):event.target.value)}/>{description}</label>
  }
  function updatePath(path:string,value:unknown) {
    if(!canEditPath(path))return
    const parts=path.split(".")
    setContent(current=>{
      const root={...current} as Record<string,unknown>
      let cursor: Record<string,unknown>|unknown[]=root
      let source: unknown=current
      for(let i=0;i<parts.length-1;i++){
        const part=parts[i]
        const next=Array.isArray(source)?source[Number(part)]:isObject(source)?source[part]:undefined
        const clone=Array.isArray(next)?[...next]:isObject(next)?{...next}:{}
        if(Array.isArray(cursor)) cursor[Number(part)]=clone
        else cursor[part]=clone
        cursor=clone as Record<string,unknown>|unknown[]
        source=next
      }
      const last=parts[parts.length-1]
      if(Array.isArray(cursor)) cursor[Number(last)]=value
      else cursor[last]=value
      return root
    })
  }
  function imageAspectRatio(path:string) {
    const normalizedPath=path.replace(/\.\d+/g,"[]")
    return masterDefinition.media.images.find(image=>image.path===normalizedPath)?.aspectRatio
  }
  function openImageEditor(path:string,fieldLabel:string) {
    if(!canEditPath(path))return
    if(imagePreviewUrl)URL.revokeObjectURL(imagePreviewUrl)
    setImagePreviewUrl("")
    setPendingImage(null)
    setImageEditorSettings(imageFrames[path]??{zoom:1,x:50,y:50,brightness:100,contrast:100})
    setActiveField({path,label:fieldLabel,kind:"image"})
    setWorkspaceVisible(false)
  }
  function textBackgrounds(styleKey:string) {
    const sectionId=styleKey.split(":")[0]
    if(styleKey.includes("ctaLabel"))return [document.theme.accent||"#d4a96a"]
    if(sectionId==="hero")return [document.theme.primary||"#173f35","#252b35"]
    if(sectionId==="header")return [document.theme.headerBackground||document.theme.background||"#173f35"]
    if(["benefits","services","products","skills","experience","education","projects"].includes(sectionId))return [document.theme.cardBackground||"#ffffff"]
    return [document.theme.background||"#ffffff"]
  }
  function openTextEditor(path:string,fieldLabel:string,styleKey:string) {
    if(isRepairMode)return
    setActiveField({path,label:fieldLabel,kind:"text",styleKey})
    const savedStyle=textStyles[styleKey]??{}
    setTextStyleDraft({...savedStyle,...(savedStyle.color?{color:readableTextColor(savedStyle.color,textBackgrounds(styleKey))}:{})})
    setWorkspaceVisible(false)
  }
  function updateTextStyle(patch:Partial<TextStyleSettings>) {
    setTextStyleDraft(current=>{
      const next={...(current??{}),...patch}
      if(patch.color&&activeField?.styleKey)next.color=readableTextColor(patch.color,textBackgrounds(activeField.styleKey))
      return next
    })
  }
  function updateImageSettings(patch:Partial<ImageFrameSettings>) {
    setImageEditorSettings(current=>({...{zoom:1,x:50,y:50,brightness:100,contrast:100},...(current??{}),...patch}))
  }
  function applyTextStyles() {
    if(isRepairMode)return
    if(!activeField?.styleKey||!textStyleDraft)return
    setTextStyles(current=>({...current,[activeField.styleKey!]:textStyleDraft}))
    setActiveField(null)
    setTextStyleDraft(null)
    setNotice("Format teks diterapkan ke preview. Tekan Save untuk menyimpan.")
  }
  async function applyImageEditor() {
    if(!activeField||activeField.kind!=="image"||!imageEditorSettings)return
    if(isRepairMode&&!pendingImage){setNotice("Pilih foto pengganti sebelum menyimpan perbaikan.");return}
    if(pendingImage){await confirmInlineImage();return}
    const nextFrames={...imageFrames,[activeField.path]:imageEditorSettings}
    const id=await saveDraft(nextFrames)
    if(!id)return
    setImageFrames(nextFrames)
    setActiveField(null)
    setImageEditorSettings(null)
    setNotice("Pengaturan gambar berhasil diterapkan dan disimpan.")
  }
  function uploadInlineImage(file?:File){
    if(!file||!activeField)return
    if(!["image/jpeg","image/png","image/webp"].includes(file.type)){setNotice("Format gambar harus JPG, PNG, atau WebP.");return}
    if(file.size>20*1024*1024){setNotice("Ukuran gambar maksimal 20 MB.");return}
    if(imagePreviewUrl)URL.revokeObjectURL(imagePreviewUrl)
    setPendingImage(file);setImagePreviewUrl(URL.createObjectURL(file))
    if(!imageEditorSettings)setImageEditorSettings({zoom:1,x:50,y:50,brightness:100,contrast:100})
    setNotice("Atur tampilan gambar, lalu terapkan.")
  }
  async function confirmInlineImage(){
    if(!pendingImage||!activeField)return
    const field=activeField
    const frameSettings=imageEditorSettings??{zoom:1,x:50,y:50,brightness:100,contrast:100}
    const nextFrames={...imageFrames,[field.path]:frameSettings}
    const id=isRepairMode?pageId:await saveDraft(nextFrames)
    if(!id)return
    setBusy(true);setNotice("Mengunggah gambar...")
    try{
      const supabase=createClient()
      const uploadFile=await optimizeImage(pendingImage)
      const extension=uploadFile.type==="image/jpeg"?"jpg":uploadFile.type==="image/png"?"png":"webp"
      const path=`${userId}/${id}/inline-${Date.now()}.${extension}`
      const {error}=await supabase.storage.from("website-assets").upload(path,uploadFile,{cacheControl:"3600",upsert:false,contentType:uploadFile.type})
      if(error)throw error
      const {data}=supabase.storage.from("website-assets").getPublicUrl(path)
      const setNestedValue=(source:unknown,parts:string[],value:unknown):unknown=>{
        if(!parts.length)return value
        const [head,...tail]=parts
        if(Array.isArray(source)){
          const copy=[...source];const index=Number(head)
          if(!Number.isInteger(index)||index<0)return copy
          copy[index]=setNestedValue(copy[index],tail,value);return copy
        }
        const copy=isObject(source)?{...source}:{}
        copy[head]=setNestedValue(copy[head],tail,value);return copy
      }
      const isThemeBackground = field.path === "theme.backgroundImage"
      const nextContent=(isThemeBackground ? content : setNestedValue(content,field.path.split("."),data.publicUrl)) as Record<string,unknown>
      const contentWithMaster:Record<string,unknown>={...nextContent,masterDefinition}
      const nextTheme = isThemeBackground ? {...document.theme,backgroundImage:data.publicUrl} : document.theme
      const oldMeta=isObject(contentWithMaster._tpw)?contentWithMaster._tpw:{}
      const payloadContent={...contentWithMaster,_tpw:{...oldMeta,editor:"universal-v1",templateGuideKey:selectedGuide,themeKey:isThemeBackground?"custom":themeKey,theme:nextTheme,imageFrames:nextFrames,textStyles,businessProfileLayout}}
      if(isRepairMode){
        const {error:updateError}=await supabase.rpc("repair_rejected_landing_page_content",{
          p_page_id:id,
          p_patch:{[repairablePaths.find(path=>field.path===path||field.path.startsWith(`${path}.`))??field.path]:readPathValue(
            payloadContent,
            repairablePaths.find(path=>field.path===path||field.path.startsWith(`${path}.`))??field.path
          )},
        })
        if(updateError)throw updateError
      }else{
        const {error:updateError}=await supabase.from("landing_pages").update({content:payloadContent}).eq("id",id).eq("owner_id",userId).is("deleted_at",null)
        if(updateError)throw updateError
      }
      setContent(contentWithMaster);setImageFrames(nextFrames)
      if(isThemeBackground){setThemeKey("custom");setThemeOverrides(nextTheme)}
      setActiveField(null);setPendingImage(null);setImageEditorSettings(null)
      if(imagePreviewUrl)URL.revokeObjectURL(imagePreviewUrl);setImagePreviewUrl("")
      setNotice(`${field.label} berhasil diunggah dan crop disimpan.`)
    }catch(error){setNotice(error instanceof Error?error.message:"Gagal mengunggah gambar. Periksa izin bucket website-assets.")}
    finally{setBusy(false)}
  }
  function cancelImageCrop(){if(imagePreviewUrl)URL.revokeObjectURL(imagePreviewUrl);setImagePreviewUrl("");setPendingImage(null);setImageEditorSettings(null);setActiveField(null);setNotice("")}
  function updateTheme(key:keyof UniversalTheme,value:string){
    setThemeOverrides(current=>({...applyThemePreset(themeKey,document.theme),...current,[key]:value}))
    setThemeKey("custom")
  }
  function uploadBackground(){
    openImageEditor("theme.backgroundImage","Background Theme")
  }
  function changeThemeStyle(value:ThemeKey){
    if(value === "custom") return
    setThemeKey(value)
    setThemeOverrides({})
  }
  async function saveDraft(imageFramesOverride?:Record<string,ImageFrameSettings>):Promise<string|null>{
    if(isRepairMode){
      setBusy(true);setNotice("Menyimpan perbaikan...")
      try{
        const patch=Object.fromEntries(repairablePaths.map(path=>[path,readPath(path)]))
        const {error}=await createClient().rpc("repair_rejected_landing_page_content",{
          p_page_id:pageId,
          p_patch:patch,
        })
        if(error)throw error
        setNotice("Perbaikan berhasil disimpan.")
        return pageId
      }catch(error){
        setNotice(error instanceof Error?error.message:"Gagal menyimpan perbaikan.")
        return null
      }finally{setBusy(false)}
    }
    const clean=slugify(slug)
    if(!title.trim() || !/^[a-z0-9][a-z0-9-]{0,38}[a-z0-9]$/.test(clean)){setNotice("Judul dan alamat website 2–40 karakter wajib valid.");return null}
    setBusy(true);setNotice("Menyimpan draft...")
    try{
      const supabase=createClient()
      const {data:check,error:checkError}=await supabase.rpc("check_landing_page_slug_availability",{p_slug:clean,p_exclude_page_id:pageId||null})
      if(checkError) throw checkError
      const available=(Array.isArray(check)?check[0]:check) as {is_available?:boolean}|null
      if(!available?.is_available) throw new Error("Alamat website sudah digunakan atau belum tersedia.")
      const oldMeta=isObject(content._tpw)?content._tpw:{}
      const payloadContent={...content,masterDefinition,_tpw:{...oldMeta,editor:"universal-v1",templateGuideKey:selectedGuide,themeKey,theme:document.theme,imageFrames:imageFramesOverride??imageFrames,textStyles,businessProfileLayout}}
      const payload={title:title.trim(),slug:clean,content:payloadContent,template_key:selectedGuide}
      let savedPageId=pageId
      if(pageId){
        const {data,error}=await supabase.from("landing_pages").update(payload).eq("id",pageId).eq("owner_id",userId).is("deleted_at",null).select("id").maybeSingle()
        if(error) throw error
        if(!data) throw new Error("Draft tidak ditemukan atau tidak dapat diedit.")
      }else{
        const {data,error}=await supabase.rpc("create_landing_page_draft",{
          p_title:payload.title,
          p_slug:payload.slug,
          p_template_key:selectedGuide,
          p_domain_type:domainType,
          p_content:payloadContent,
        })
        if(error) throw error
        const created=Array.isArray(data)?data[0]:data
        if(!isObject(created)||typeof created.page_id!=="string"||typeof created.allocated_slug!=="string") throw new Error("Draft tidak mengembalikan identitas website yang valid.")
        savedPageId=created.page_id
        setSlug(created.allocated_slug)
        setPageId(created.page_id);window.history.replaceState(null,"",`/dashboard/editor/${created.page_id}`)
      }
      setNotice("Draft berhasil disimpan.")
      return savedPageId || null
    }catch(e){setNotice(e instanceof Error?e.message:"Gagal menyimpan draft.");return null}
    finally{setBusy(false)}
  }
  async function submit(){
    if(submissionLimitReached){setNotice("Kuota ajuan sudah penuh. Tunggu hasil review sebelum mengajukan lagi.");return}
    const id=await saveDraft();if(!id)return
    setBusy(true)
    try{const {error}=await createClient().rpc("submit_landing_page",{p_page_id:id});if(error)throw error;setNotice("Website berhasil diajukan untuk pemeriksaan Admin.");router.push("/dashboard");router.refresh()}
    catch(e){setNotice(e instanceof Error?e.message:"Gagal mengajukan website.")}finally{setBusy(false)}
  }
  return <main className="ue-shell">
    <header className="ue-top ue-persistent-bar"><div className="ue-brand"><small>TPW-LP · UNIVERSAL EDITOR</small><h1>{isRepairMode?"Perbaiki Website":"Edit Website"}</h1><p>{GUIDE_LABEL[selectedGuide]}</p></div><div className="ue-actions"><button className="ue-save" disabled={busy} onClick={()=>void saveDraft()}><span aria-hidden="true">▣</span> {isRepairMode?"Simpan Perbaikan":"Save"}</button>{canSubmitPage && <button className="ue-submit" disabled={busy||submissionLimitReached} onClick={()=>void submit()}><span aria-hidden="true">↗</span> {isRepairMode?"Ajukan Ulang":"Ajukan"}</button>}<button className="ue-dashboard" type="button" onClick={()=>{if(busy)return;router.push("/dashboard")}}><span aria-hidden="true">⌂</span> Dashboard</button></div></header>
    <div className="ue-workspace-note">{isRepairMode
      ? `Admin meminta perbaikan pada: ${repairablePaths.join(", ") || "tidak ada field yang dapat diedit"}. Identitas dan field lain tetap terkunci.`
      : "Klik teks atau foto pada preview untuk mengedit langsung. Pengaturan tersedia melalui workspace."}</div>
    {isRepairMode&&submissionLimitReached&&<p className="ue-notice" role="status">Kuota ajuan sedang penuh ({pendingSubmissionCount}/3). Perbaikan tetap dapat disimpan, lalu ajukan ulang setelah slot tersedia.</p>}
    <section className="ue-identity-panel" aria-label="Identitas landing page">
      <div className="ue-identity-heading"><strong>Identitas Website</strong><span>{GUIDE_LABEL[selectedGuide]}</span></div>
      <div className="ue-identity-fields">
        <label>Judul Website<input value={title} disabled={isRepairMode} onChange={event=>setTitle(event.target.value)} placeholder="Nama website"/></label>
        <label>Alamat / Subdomain<div className="ue-slug"><input value={slug} disabled={isRepairMode} onChange={event=>setSlug(slugify(event.target.value))} placeholder="alamat-website"/><span>{domainType === "lpf" ? "-lpf" : ""}.tpw.my.id</span></div></label>
        {!isRepairMode&&<label>Theme Style / Mode<select value={themeKey} onChange={event=>changeThemeStyle(event.target.value as ThemeKey)}>{THEME_PRESETS.map(preset=><option key={preset.key} value={preset.key}>{preset.name}</option>)}<option value="custom" disabled>Custom · hasil modifikasi</option></select></label>}
      </div>
    </section>
    {workspaceVisible && <section className="ue-floating-workspace" aria-label="Workspace editor">
      <div className="ue-workspace-tabs">
        {!isRepairMode&&<button type="button" className={workspaceTab==="theme"?"is-active":""} onClick={()=>setWorkspaceTab("theme")}><span>◈</span><small>Theme</small></button>}
        <button type="button" className={workspaceTab==="content"?"is-active":""} onClick={()=>setWorkspaceTab("content")}><span>☷</span><small>Content</small></button>
        {masterHasField("gallery") && <button type="button" className={workspaceTab==="gallery"?"is-active":""} onClick={()=>setWorkspaceTab("gallery")}><span>▦</span><small>Gallery</small></button>}
        {!isRepairMode&&<button type="button" className={workspaceTab==="media"?"is-active":""} onClick={()=>setWorkspaceTab("media")}><span>⚙</span><small>Media & Contact</small></button>}
        <button type="button" className="ue-workspace-hide" title="Sembunyikan editor" onClick={()=>setWorkspaceVisible(false)}>⌄</button>
      </div>
      <div className="ue-workspace-body">
      {workspaceTab==="content" && <>
    {!isRepairMode&&<section className="ue-category-picker" aria-label="Pilih kategori website">
      <div className="ue-category-heading"><div><strong>Jenis / Kategori Website</strong><p>Master Guide menentukan struktur, field, batas konten, dan Theme Style awal.</p></div><span>{guideLoading ? "MEMUAT GUIDE..." : "5 KATEGORI"}</span></div>
      <div className="ue-category-grid">
        {GUIDE_KEYS.map((key) => <button type="button" key={key} disabled={guideLoading || busy} className={`ue-category-card ${selectedGuide === key ? "is-selected" : ""}`} aria-pressed={selectedGuide === key} onClick={() => void chooseGuide(key)}>
          <span className="ue-category-check">{selectedGuide === key ? "✓" : "＋"}</span>
          <strong>{GUIDE_LABEL[key]}</strong><small>{GUIDE_DESCRIPTION[key]}</small>
        </button>)}
      </div>
    </section>}
    {masterContentFields.length>0&&<section className="ue-bp-manager ue-master-content-fields" aria-label="Konten dari Template Master"><div className="ue-bp-manager-heading"><div><strong>Konten Website</strong><p>Field mengikuti konfigurasi Template Master.</p></div><span>{masterContentFields.length} field</span></div><div className="ue-bp-item-fields">{masterContentFields.map(field=>renderMasterField(field))}</div></section>}
    {isRepairMode&&masterHasField("ctaLabel")&&<section className="ue-bp-manager ue-master-content-fields" aria-label="Call to action">{renderMasterField(masterField("ctaLabel")!)}</section>}
    {selectedGuide === "business-profile" && masterHasField("services") && <ServicesManager value={content.services} onChange={value=>update("services",value)} onPickImage={openImageEditor}/>}
    {selectedGuide === "business-profile" && masterHasField("products") && <ProductsManager value={content.products} onChange={value=>update("products",value)} onPickImage={openImageEditor}/>}
    {selectedGuide === "business-profile" && masterHasField("advantages") && <AdvantagesManager title={masterField("advantages")?.label ?? "Keunggulan Usaha"} value={content.advantages} onChange={value=>update("advantages",value)}/>}
    {selectedGuide === "personal-cv" && <>
      {/* Personal CV image controls stay filtered by the resolved Master field list. */}
      <CvImagesManager photo={content.photo} officePhoto={content.officePhoto} onPickImage={openImageEditor} enabledPaths={enabledMasterFields.filter(field=>field.kind==="image").map(field=>field.path)}/>
      {masterHasField("skills") && <StringListManager title={masterField("skills")?.label ?? "Keahlian"} description="Satu keahlian per item agar mudah dipindai." itemLabel="Keahlian" addLabel="Tambah keahlian" value={content.skills} onChange={value=>update("skills",value)}/>}
      {masterHasField("experiences") && <ExperienceManager value={content.experiences} onChange={value=>update("experiences",value)}/>}
      {masterHasField("education") && <EducationManager value={content.education} onChange={value=>update("education",value)}/>}
      {masterHasField("projects") && <ProjectsManager title={masterField("projects")?.label ?? "Karya Pilihan"} value={content.projects} onChange={value=>update("projects",value)} onPickImage={openImageEditor}/>}
    </>}
    {selectedGuide === "digital-menu" && masterSectionEnabled("products") && masterHasField("categories") && <MenuManager value={content.categories} onChange={value=>update("categories",value)} onPickImage={openImageEditor}/>}
    {selectedGuide === "product-catalog" && <>
      {masterHasField("advantages") && <AdvantagesManager title={masterField("advantages")?.label ?? "Keunggulan Produk"} value={content.advantages} onChange={value=>update("advantages",value)}/>}
      {masterHasField("categories") && <StringListManager title={masterField("categories")?.label ?? "Kategori Produk"} description="Kelola nama kategori yang digunakan pada katalog." itemLabel="Kategori" addLabel="Tambah kategori" value={content.categories} onChange={value=>update("categories",value)}/>}
      {masterHasField("products") && <ProductsManager title={masterField("products")?.label ?? "Daftar Produk"} showFeatured categoryOptions={Array.isArray(content.categories)?content.categories.map(String):[]} value={content.products} onChange={value=>update("products",value)} onPickImage={openImageEditor}/>}
    </>}
    {selectedGuide === "creative-portfolio" && <>
      {(masterHasField("studioStoryTitle")||masterHasField("studioStory")) && <section className="ue-bp-manager" aria-label="Cerita studio"><div className="ue-bp-manager-heading"><div><strong>{masterField("studioStoryTitle")?.label ?? masterField("studioStory")?.label ?? "Cerita Studio"}</strong><p>Prinsip dan pendekatan kerja studio.</p></div></div><div className="ue-bp-item-fields">{masterHasField("studioStoryTitle")&&<label>{masterField("studioStoryTitle")?.label}<input value={String(content.studioStoryTitle??"")} onChange={event=>update("studioStoryTitle",event.target.value)}/></label>}{masterHasField("studioStory")&&<label className="is-wide">{masterField("studioStory")?.label}<textarea rows={4} value={String(content.studioStory??"")} onChange={event=>update("studioStory",event.target.value)}/></label>}</div></section>}
      {masterHasField("skills") && <StringListManager title={masterField("skills")?.label ?? "Keahlian"} description="Area praktik dan keahlian kreatif." itemLabel="Keahlian" addLabel="Tambah keahlian" value={content.skills} onChange={value=>update("skills",value)}/>}
      {masterHasField("experiences") && <ExperienceManager value={content.experiences} onChange={value=>update("experiences",value)}/>}
      {masterHasField("projects") && <ProjectsManager title={masterField("projects")?.label ?? "Proyek pilihan"} value={content.projects} onChange={value=>update("projects",value)} onPickImage={openImageEditor}/>}
    </>}
    {selectedGuide === "gallery-photo" && masterHasField("collections") && <ProjectsManager title={masterField("collections")?.label ?? "Koleksi foto"} value={content.collections} onChange={value=>update("collections",value)} onPickImage={openImageEditor}/>}
      </>}
      {!isRepairMode&&workspaceTab==="theme" && <details className="ue-style-panel" open><summary>Theme · {THEME_PRESETS.find(t=>t.key===themeKey)?.name || "Custom"}</summary><section aria-label="Pengaturan Theme">
      <div className="ue-style-heading"><div><strong>Theme Style</strong><p>Dark, Light, dan Colorful adalah preset utuh. Pengubahan properti akan menjadi Custom.</p></div><span>{THEME_PRESETS.find(t=>t.key===themeKey)?.name || "Custom · hasil modifikasi"}</span></div>
      <div className="ue-style-grid">
        <label>Warna utama<input type="color" value={document.theme.primary || "#28634c"} onChange={e=>updateTheme("primary",e.target.value)}/></label>
        <label>Warna aksen<input type="color" value={document.theme.accent || "#9aab65"} onChange={e=>updateTheme("accent",e.target.value)}/></label>
        <label>Background halaman<input type="color" value={document.theme.background || "#f7f8f3"} onChange={e=>updateTheme("background",e.target.value)}/></label>
        <label>Warna teks<input type="color" value={document.theme.text || "#29342e"} onChange={e=>updateTheme("text",e.target.value)}/></label>
        <label>Background header<input type="color" value={document.theme.headerBackground || "#ffffff"} onChange={e=>updateTheme("headerBackground",e.target.value)}/></label>
        <label>Teks header<input type="color" value={document.theme.headerText || "#26372f"} onChange={e=>updateTheme("headerText",e.target.value)}/></label>
        <label>Background kartu<input type="color" value={document.theme.cardBackground || "#ffffff"} onChange={e=>updateTheme("cardBackground",e.target.value)}/></label>
        <label>Background footer<input type="color" value={document.theme.footerBackground || "#e9eee7"} onChange={e=>updateTheme("footerBackground",e.target.value)}/></label>
        <label className="ue-style-wide">Jenis huruf
          <select value={document.theme.fontFamily || "Arial, sans-serif"} onChange={e=>updateTheme("fontFamily",e.target.value)}>
            <optgroup label="Sans-serif"><option value="Arial, Helvetica, sans-serif">Arial</option><option value="Helvetica, Arial, sans-serif">Helvetica</option><option value="Inter, Arial, sans-serif">Inter</option><option value="Lato, Arial, sans-serif">Lato</option><option value="Poppins, Arial, sans-serif">Poppins</option><option value="Verdana, Geneva, sans-serif">Verdana</option></optgroup>
            <optgroup label="Serif"><option value="'Times New Roman', Times, serif">Times New Roman</option><option value="Georgia, serif">Georgia</option><option value="Merriweather, Georgia, serif">Merriweather</option><option value="Playfair Display, Georgia, serif">Playfair Display</option></optgroup>
            <optgroup label="Rounded / Display"><option value="Nunito, Arial, sans-serif">Nunito</option><option value="Quicksand, Arial, sans-serif">Quicksand</option><option value="Oswald, Impact, sans-serif">Oswald</option><option value="'Arial Black', Arial, sans-serif">Arial Black</option></optgroup>
          </select>
        </label>
        <div className="ue-style-wide ue-font-style"><span>Gaya tulisan</span><div role="group" aria-label="Gaya tulisan">
          <button type="button" className={(document.theme.fontStyle||"normal")==="normal"?"is-active":""} onClick={()=>updateTheme("fontStyle","normal")}>Normal</button>
          <button type="button" className={document.theme.fontStyle==="bold"?"is-active":""} onClick={()=>updateTheme("fontStyle","bold")}>Bold</button>
          <button type="button" className={document.theme.fontStyle==="italic"?"is-active":""} onClick={()=>updateTheme("fontStyle","italic")}>Italic</button>
        </div></div>
        <div className="ue-background-picker">
          <div className="ue-background-title"><span>Background · {THEME_PRESETS.find(t=>t.key===themeKey)?.backgroundLabel || "Custom"}</span><small>Foto dikompres otomatis · Ukuran sumber maksimal 20 MB</small></div>
          <div className="ue-background-controls">
            <button type="button" className="ue-upload-background" disabled={busy} onClick={uploadBackground}>{document.theme.backgroundImage ? "Ganti Foto" : "Pilih Foto"}</button>
            {document.theme.backgroundImage && <button type="button" className="ue-remove-background" onClick={()=>updateTheme("backgroundImage","")}>Hapus Foto</button>}
            {document.theme.backgroundImage && <img className="ue-background-thumb" src={document.theme.backgroundImage} alt="Preview background"/>}
          </div>
        </div>
        <label>Posisi foto<select value={document.theme.backgroundPosition || "center"} onChange={e=>updateTheme("backgroundPosition",e.target.value)}><option value="center">Tengah</option><option value="top">Atas</option><option value="bottom">Bawah</option><option value="left">Kiri</option><option value="right">Kanan</option></select></label>
        <label>Ukuran foto<select value={document.theme.backgroundSize || "cover"} onChange={e=>updateTheme("backgroundSize",e.target.value)}><option value="cover">Penuhi area</option><option value="contain">Tampilkan utuh</option><option value="auto">Ukuran asli</option></select></label>
        <label className="ue-style-wide ue-overlay-control">Kegelapan foto <strong>{Math.round(Number((document.theme.backgroundOverlay||"rgba(0, 0, 0, 0.35)").match(/([0-9.]+)\s*\)$/)?.[1]||0.35)*100)}%</strong>
          <input type="range" min="0" max="80" step="5" value={Math.round(Number((document.theme.backgroundOverlay||"rgba(0, 0, 0, 0.35)").match(/([0-9.]+)\s*\)$/)?.[1]||0.35)*100)} onChange={e=>updateTheme("backgroundOverlay",`rgba(0, 0, 0, ${Number(e.target.value)/100})`)}/>
          <small>Geser ke kiri agar foto lebih terang, ke kanan agar lebih gelap.</small>
        </label>
      </div>
    </section></details>}
      {workspaceTab==="gallery" && masterHasField("gallery") && <section className="ue-gallery-manager" aria-label="Kelola galeri">
        <div className="ue-gallery-manager-heading"><div><strong>Galeri Foto</strong><p>Foto dapat dipilih dan diatur melalui Image Editor.</p></div><button type="button" disabled={busy || guideLoading} onClick={()=>{const index=Array.isArray(content.gallery)?content.gallery.length:0;openImageEditor(`gallery.${index}`,`Foto galeri ${index+1}`)}}>＋ Tambah Foto</button></div>
        <div className="ue-gallery-manager-list">{(Array.isArray(content.gallery)?content.gallery:[]).map((item,index)=> <div className="ue-gallery-manager-item" key={`${index}-${String(item)}`}><button type="button" className="ue-gallery-manager-preview" disabled={busy || guideLoading} onClick={()=>openImageEditor(`gallery.${index}`,`Foto galeri ${index+1}`)}>{typeof item === "string" && item ? <img src={item} alt={`Galeri ${index+1}`}/> : <span>＋ Pilih Foto</span>}</button><span>Foto {index+1}</span><button type="button" className="ue-gallery-manager-delete" disabled={busy || guideLoading} onClick={()=>update("gallery",(content.gallery as unknown[]).filter((_,itemIndex)=>itemIndex!==index))}>Hapus</button></div>)}</div>
        {(!Array.isArray(content.gallery)||content.gallery.length===0) && <p className="ue-tab-help">Belum ada foto galeri. Tambahkan foto untuk menampilkan bagian galeri pada website.</p>}
      </section>}
      {!isRepairMode&&workspaceTab==="media" && <section className="ue-media-manager" aria-label="Kontak dan media website">
        <div className="ue-media-group"><strong>Fitur Tambahan</strong><div className="ue-media-grid">
          {FEATURE_KEYS.map(({key,label})=><div key={key} className="ue-feature-toggle"><span>{label}</span><button type="button" aria-pressed={featureOn(key)} className={featureOn(key)?"is-on":""} onClick={()=>update("features",{...features,[key]:!featureOn(key)})}>{featureOn(key)?"ON":"OFF"}</button></div>)}
        </div><small>Fitur yang OFF disembunyikan, tetapi datanya tetap tersimpan dan muncul kembali saat ON.</small></div>
        <div className="ue-media-group" style={{display:"none"}}><strong>Kontak lama</strong><div className="ue-media-grid">
          {([["contact.whatsapp","WhatsApp"],["contact.phone","Telepon"],["contact.email","Email"],["contact.website","Website"],["contact.address","Alamat"]] as const).map(([path,name])=><label key={path}>{name}<input value={String(readPath(path)??"")} onChange={e=>updatePath(path,e.target.value)} placeholder={name}/></label>)}
        </div></div>
        <div className="ue-media-group" style={{display:"none"}}><strong>Media Sosial</strong><div className="ue-media-grid">
          {([["social.instagram","Instagram"],["social.facebook","Facebook"],["social.tiktok","TikTok"],["social.youtube","YouTube"],["social.linkedin","LinkedIn"],["social.behance","Behance"]] as const).map(([path,name])=>{const platform=path.split(".")[1];const locked=socialLocked && Object.keys(lockedSocials).map(k=>k.toLowerCase()).includes(platform);return <label key={path}>{name}{locked?" · terkunci":""}<input value={String(readPath(path)??"")} disabled={locked} onChange={e=>{if(!locked)updatePath(path,e.target.value)}} placeholder="https://"/></label>})}
        </div>{socialLocked && <small>Sebagai anggota LPF, media sosial terverifikasi bersifat wajib dan tidak dapat diubah atau dihapus.</small>}</div>
        {masterDefinition.sharedComponents.contact.enabled && <div className="ue-media-group"><strong>Contact</strong><div className="ue-media-grid">
          {masterDefinition.sharedComponents.contact.fields.map(name=>{const field=masterField(`contact.${name}`);return field?renderMasterField(field):null})}
        </div></div>}
        {masterDefinition.sharedComponents.social.enabled && masterHasField("social") && <div className="ue-media-group"><strong>Social Media URLs</strong><div className="ue-media-grid">
          {masterDefinition.sharedComponents.social.platforms.map(platform=>{const locked=isSocialLocked(platform);return <label key={platform}>{SOCIAL_PLATFORM_LABELS[platform]??platform} URL{locked?" · terkunci":""}<input value={String(readPath(`social.${platform}`)??"")} disabled={locked} onChange={e=>{if(!locked)updatePath(`social.${platform}`,e.target.value)}} placeholder="https://"/></label>})}
        </div>{socialLocked && <small>URL yang terverifikasi dan terkunci tidak dapat diubah.</small>}</div>}
        {enabledMasterFields.some(field=>field.path.startsWith("whatsappMarketing.")) && <div className="ue-media-group"><strong>WhatsApp Marketing · Floating</strong>
          {enabledMasterFields.filter(field=>field.path.startsWith("whatsappMarketing.")).map(field=>renderMasterField(field))}
        </div>}
        {(masterHasField("ctaLabel")||masterHasField("ctaHref")) && <div className="ue-media-group"><strong>Call to Action</strong><div className="ue-media-grid">
          {masterField("ctaLabel")&&renderMasterField(masterField("ctaLabel")!)}
          {masterField("ctaHref")&&renderMasterField(masterField("ctaHref")!)}
        </div></div>}
        {masterDefinition.sharedComponents.maps.enabled && masterField("location") && <div className="ue-media-group"><strong>{masterField("location")?.label ?? "Lokasi & Maps"}</strong><div className="ue-media-grid">
          {masterField("location")?.children?.map(field=>renderMasterField(field,`location.${field.path}`))}
        </div><small>Maps Embed URL dapat diisi dari Google Maps → Bagikan → Sematkan peta.</small></div>}
        {masterDefinition.sharedComponents.video.enabled && masterHasField("video.url") && <div className="ue-media-group"><strong>YouTube Embed</strong><div className="ue-media-grid">
          {enabledMasterFields.filter(field=>field.section==="video").map(field=>renderMasterField(field))}
        </div><small>Embed responsif 16:9 menggunakan sumber YouTube pada preview dan website.</small></div>}
        <div className="ue-media-group" style={{display:"none"}}><strong>Video / Embed lama</strong><label>URL YouTube atau video<input value={String(content.youtubeUrl??content.videoUrl??"")} onChange={e=>update("youtubeUrl",e.target.value)} placeholder="https://youtu.be/..."/></label></div>
      </section>}
      </div></section>}
    {!workspaceVisible && <button type="button" className="ue-reopen-workspace" onClick={()=>setWorkspaceVisible(true)} aria-label="Buka workspace editor">✎ <span>Editor</span></button>}
    <div className="ue-layout ue-visual-layout">
      <nav className="ue-section-nav" aria-label="Bagian website">
        {document.sections.filter(section=>section.visible).map(section=>{
          const navItems:Record<string,{icon:string;label:string}>= {header:{icon:"◉",label:"Identitas"},hero:{icon:"▣",label:"Hero"},about:{icon:"ⓘ",label:"Tentang"},services:{icon:"☷",label:"Layanan"},products:{icon:"◇",label:"Produk"},gallery:{icon:"▦",label:"Galeri"},contact:{icon:"✉",label:"Kontak"},location:{icon:"⌖",label:"Lokasi"}}
          const item=navItems[section.type]||{icon:"•",label:section.type}
          return <button key={section.id} type="button" title={item.label} aria-label={item.label} onClick={()=>{const node=window.document.getElementById(`ue-section-${section.id}`);node?.scrollIntoView({behavior:"smooth",block:"start"})}}><span aria-hidden="true">{item.icon}</span></button>
        })}
      </nav>
      <section className="ue-preview ue-canvas"><div className="ue-preview-head">AREA EDIT WEBSITE <span>{isRepairMode?"Mode perbaikan terbatas":`${THEME_PRESETS.find(t=>t.key===themeKey)?.name || "Custom"} · Klik elemen untuk mengubah`}</span></div><div className="ue-preview-frame"><UniversalRenderer document={document} editable={!isRepairMode} onSelectField={(path: string, fieldLabel: string, kind: "text" | "image" = "text", styleKey=`section:${path}`)=>kind==="image"?openImageEditor(path,fieldLabel):openTextEditor(path,fieldLabel,styleKey)}/></div></section>
    </div>
    {activeField?.kind==="text" && textStyleDraft && <div className="ue-inline-editor ue-text-editor" role="dialog" aria-modal="true" aria-label={`Text Editor — ${activeField.label}`}>
      <div className="ue-editor-dialog-heading"><div><strong>Text Editor</strong><span>{activeField.label}</span></div><button type="button" onClick={()=>{setActiveField(null);setTextStyleDraft(null)}} aria-label="Tutup">×</button></div>
      <label className="ue-text-content-label">Teks<textarea autoFocus rows={activeField.path==="introduction"||activeField.path==="about"||activeField.path.includes("description")?4:2} value={String(readPath(activeField.path)??"")} onChange={event=>updatePath(activeField.path,event.target.value)}/></label>
      <div className="ue-text-controls">
        <label>Font family<select value={textStyleDraft.fontFamily??""} onChange={event=>updateTextStyle({fontFamily:event.target.value||undefined})}><option value="">Ikuti theme</option>{TEXT_FONT_FAMILIES.map(font=><option key={font} value={font}>{font.split(",")[0].replaceAll("'","")}</option>)}</select></label>
        <label>Warna teks<div className="ue-text-color-control"><input type="color" value={textStyleDraft.color||readableTextColor(document.theme.text||"#263247",textBackgrounds(activeField.styleKey||"about:default"))} onChange={event=>updateTextStyle({color:event.target.value})}/><span>{textStyleDraft.color||"Kontras otomatis"}</span></div></label>
        <label>Ukuran font (px)<input type="number" min="10" max="96" value={textStyleDraft.fontSize??16} onChange={event=>updateTextStyle({fontSize:Math.max(10,Math.min(96,Number(event.target.value)||16))})}/></label>
        <div className="ue-text-format-group"><span>Format</span><div role="group" aria-label="Format teks"><button type="button" aria-pressed={textStyleDraft.bold===true} className={textStyleDraft.bold===true?"is-active":""} onClick={()=>updateTextStyle({bold:!textStyleDraft.bold})}><strong>B</strong></button><button type="button" aria-pressed={textStyleDraft.italic===true} className={textStyleDraft.italic===true?"is-active":""} onClick={()=>updateTextStyle({italic:!textStyleDraft.italic})}><em>I</em></button></div></div>
        <div className="ue-text-format-group"><span>Alignment</span><div role="group" aria-label="Text alignment">{(["left","center","right"] as const).map((alignment,index)=><button type="button" key={alignment} aria-label={`Rata ${alignment}`} aria-pressed={(textStyleDraft.textAlign||"left")==alignment} className={(textStyleDraft.textAlign||"left")==alignment?"is-active":""} onClick={()=>updateTextStyle({textAlign:alignment})}>{["≡","☰","≡"][index]}</button>)}</div></div>
      </div>
      <small className="ue-text-contrast-note">Warna dengan kontras rendah otomatis diganti ke warna yang lebih terbaca. Perubahan langsung terlihat pada preview.</small>
      <div className="ue-editor-dialog-actions"><button type="button" className="ue-crop-reset" onClick={()=>{setActiveField(null);setTextStyleDraft(null)}}>Batal</button><button type="button" onClick={applyTextStyles}>Terapkan</button></div>
    </div>}
    {activeField?.kind==="image" && imageEditorSettings && <div className="ue-crop-backdrop" role="dialog" aria-modal="true" aria-label="Image Editor">
      <div className="ue-crop-dialog ue-image-editor"><div className="ue-crop-heading"><div><strong>Image Editor</strong><small>{activeField.label} · crop dan koreksi gambar</small></div><button type="button" onClick={cancelImageCrop} aria-label="Tutup">×</button></div>
        <div className={`ue-crop-frame ${activeField.path.includes("logo")?"is-logo":"is-card"}`} style={{aspectRatio:(imageEditorSettings.aspectRatio||imageAspectRatio(activeField.path)||"16:9").replace(":"," / ")}}>
          {(imagePreviewUrl||(activeField.path==="theme.backgroundImage"?document.theme.backgroundImage:String(readPath(activeField.path)??"")))?<img src={imagePreviewUrl||(activeField.path==="theme.backgroundImage"?document.theme.backgroundImage:String(readPath(activeField.path)??""))} alt="Pratinjau gambar" style={{objectFit:activeField.path.includes("logo")?"contain":"cover",objectPosition:`${imageEditorSettings.x}% ${imageEditorSettings.y}%`,transform:activeField.path.includes("logo")?"none":`scale(${imageEditorSettings.zoom})`,filter:`brightness(${imageEditorSettings.brightness??100}%) contrast(${imageEditorSettings.contrast??100}%)`,transformOrigin:"center center"}}/>:<span>Belum ada gambar. Pilih Ganti Gambar untuk mengunggah.</span>}
        </div>
        {!isRepairMode&&<div className="ue-image-control-grid">
          <label>Crop / aspect ratio<select value={imageEditorSettings.aspectRatio??""} onChange={event=>updateImageSettings({aspectRatio:event.target.value||undefined})}><option value="">Ikuti template ({imageAspectRatio(activeField.path)||"16:9"})</option>{IMAGE_ASPECT_RATIOS.map(ratio=><option key={ratio} value={ratio}>{ratio}</option>)}</select></label>
          <label>Zoom <strong>{imageEditorSettings.zoom.toFixed(1)}×</strong><input type="range" min="1" max="3" step="0.05" value={imageEditorSettings.zoom} onChange={event=>updateImageSettings({zoom:Number(event.target.value)})}/></label>
          <label>Brightness <strong>{imageEditorSettings.brightness??100}%</strong><input type="range" min="50" max="150" value={imageEditorSettings.brightness??100} onChange={event=>updateImageSettings({brightness:Number(event.target.value)})}/></label>
          <label>Contrast <strong>{imageEditorSettings.contrast??100}%</strong><input type="range" min="50" max="150" value={imageEditorSettings.contrast??100} onChange={event=>updateImageSettings({contrast:Number(event.target.value)})}/></label>
          <label>Posisi horizontal <strong>{imageEditorSettings.x}%</strong><input type="range" min="0" max="100" value={imageEditorSettings.x} onChange={event=>updateImageSettings({x:Number(event.target.value)})}/></label>
          <label>Posisi vertikal <strong>{imageEditorSettings.y}%</strong><input type="range" min="0" max="100" value={imageEditorSettings.y} onChange={event=>updateImageSettings({y:Number(event.target.value)})}/></label>
        </div>}
        <div className="ue-editor-dialog-actions">{!isRepairMode&&<button type="button" className="ue-crop-reset" onClick={()=>updateImageSettings({zoom:1,x:50,y:50,brightness:100,contrast:100,aspectRatio:undefined})}>Reset</button>}<button type="button" onClick={()=>imageInputRef.current?.click()}>{pendingImage?"Pilih Gambar Lain":isRepairMode?"Pilih Foto Pengganti":"Ganti Gambar"}</button><button type="button" disabled={busy||(isRepairMode&&!pendingImage)} onClick={()=>void applyImageEditor()}>{busy?"Menyimpan…":isRepairMode?"Simpan Foto":"Terapkan"}</button></div>
      </div></div>}
    <input ref={imageInputRef} type="file" accept="image/*" hidden onChange={e=>{uploadInlineImage(e.target.files?.[0]);e.currentTarget.value=""}} />
    {notice&&<p className="ue-notice" role="status">{notice}</p>}
    <style jsx>{`
      .ue-workspace-note{max-width:1500px;margin:14px auto;color:#b9c8b0;font-size:13px}.ue-section-nav{position:sticky;top:14px;display:flex;flex-direction:column;gap:8px;align-self:start;width:54px}.ue-section-nav button{display:grid;place-items:center;width:48px;height:48px;border:1px solid #34363d;border-radius:12px;background:#1c1d23;color:#e8e8eb;font-size:21px;cursor:pointer;transition:background .15s,border-color .15s}.ue-section-nav button:hover,.ue-section-nav button:focus-visible{border-color:#8bba72;background:#293126;outline:none}.ue-visual-layout{grid-template-columns:64px minmax(0,1fr)!important;align-items:start}.ue-canvas{position:relative;top:auto}.ue-canvas .ue-preview-frame{max-height:none;overflow:visible}.ue-inline-editor{position:fixed;z-index:100;left:50%;bottom:24px;transform:translateX(-50%);width:min(560px,calc(100vw - 28px));padding:14px;border:1px solid #8bba72;border-radius:12px;background:#202127;box-shadow:0 18px 60px #0009}.ue-inline-editor>div{display:flex;justify-content:space-between;align-items:center;margin-bottom:8px}.ue-inline-editor button{border:0;background:transparent;color:#fff;font-size:24px;cursor:pointer}.ue-inline-editor textarea{width:100%;box-sizing:border-box;background:#111216;color:#fff;border:1px solid #4b4d55;border-radius:8px;padding:10px;font:inherit}.ue-inline-editor small{display:block;color:#a1a1aa;margin-top:6px}.ue-style-panel>summary{cursor:pointer;color:#e8e8eb;font-weight:600}.ue-shell{min-height:100vh;background:#101114;color:#f4f4f5;padding:28px;}.ue-top{display:flex;justify-content:space-between;gap:20px;align-items:center;max-width:1500px;margin:auto}.ue-top small{color:#a1a1aa;letter-spacing:.12em}.ue-top h1{font-size:28px;margin:7px 0}.ue-top p,.ue-hint{color:#a1a1aa}.ue-actions{display:flex;gap:10px}.ue-actions button{border:1px solid #56604e;border-radius:8px;padding:11px 16px;background:#8bba72;color:#111;font-weight:700;cursor:pointer}.ue-actions button:disabled{opacity:.5}.ue-meta{max-width:1500px;margin:22px auto;display:grid;grid-template-columns:1fr 1fr 220px;gap:12px}.ue-meta label,.ue-field{display:flex;flex-direction:column;gap:7px;color:#c9c9ce;font-size:13px}.ue-meta input,.ue-meta select,.ue-field input,.ue-field textarea{width:100%;box-sizing:border-box;background:#202127;border:1px solid #41434b;border-radius:7px;padding:10px;color:#fff;font:inherit}.ue-slug{display:flex;align-items:center;gap:8px}.ue-slug span{white-space:nowrap;color:#a1a1aa}.ue-layout{max-width:1500px;margin:auto;display:grid;grid-template-columns:minmax(320px, .8fr) minmax(0,1.2fr);gap:18px;align-items:start}.ue-panel,.ue-preview{background:#1c1d23;border:1px solid #34363d;border-radius:12px;padding:18px;min-width:0}.ue-panel h2{margin:0}.ue-field{margin:15px 0}.ue-field small{color:#92939b}.ue-preview{position:sticky;top:12px}.ue-preview-head{font-size:11px;letter-spacing:.12em;color:#a1a1aa;display:flex;justify-content:space-between;margin-bottom:12px}.ue-preview-frame{background:white;color:#222;max-height:calc(100vh - 100px);overflow:auto;border-radius:8px}
       .ue-category-picker{max-width:1500px;margin:16px auto;padding:14px;border:1px solid #34363d;border-radius:12px;background:#191a20}
       .ue-category-heading{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:12px;color:#f4f4f5}
       .ue-category-heading p{margin:4px 0 0;color:#a1a1aa;font-size:12px}.ue-category-heading>span{font-size:10px;letter-spacing:.1em;color:#b8c5ad;white-space:nowrap}
       .ue-category-grid{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:8px}
       .ue-category-card{display:flex;flex-direction:column;align-items:flex-start;gap:7px;min-width:0;min-height:90px;padding:11px;border:1px solid #41434b;border-radius:9px;background:#22242b;color:#f4f4f5;text-align:left;cursor:pointer}
       .ue-category-card:hover{border-color:#8bba72}.ue-category-card.is-selected{border:2px solid #8bba72;background:#293126;padding:10px}.ue-category-card:disabled{opacity:.6;cursor:wait}
       .ue-category-card strong{font-size:12px}.ue-category-card small{font-size:11px;line-height:1.4;color:#b8bac3}.ue-category-check{display:grid;place-items:center;width:19px;height:19px;border-radius:50%;background:#383b42;color:#d8dbe0}.ue-category-card.is-selected .ue-category-check{background:#8bba72;color:#111}
       @media(max-width:900px){.ue-category-grid{grid-template-columns:repeat(3,minmax(0,1fr))}}
       @media(max-width:600px){.ue-category-picker{padding:11px;margin:12px auto}.ue-category-grid{display:flex;overflow-x:auto;gap:8px;padding-bottom:6px;scroll-snap-type:x mandatory}.ue-category-card{flex:0 0 190px;scroll-snap-align:start}.ue-category-heading{align-items:flex-start}.ue-category-heading p{max-width:240px}}
       .ue-services-manager{max-width:1500px;margin:0 auto 14px;padding:16px;border:1px solid #34363d;border-radius:12px;background:#1c1d23;color:#f4f4f5}.ue-service-manager-list{display:grid;gap:10px}.ue-service-manager-item{display:grid;grid-template-columns:110px minmax(0,1fr) auto;gap:12px;align-items:start;padding:10px;border:1px solid #34363d;border-radius:9px}.ue-service-manager-image{width:110px;aspect-ratio:4/3;display:grid;place-items:center;overflow:hidden;border:1px dashed #59634f;border-radius:8px;background:#24262d;color:#d8dbe0;cursor:pointer}.ue-service-manager-image img{width:100%;height:100%;object-fit:cover}.ue-service-manager-item>div{display:grid;gap:8px}.ue-services-manager label{display:grid;gap:5px;color:#c9c9ce;font-size:12px}.ue-services-manager input,.ue-services-manager textarea{width:100%;min-width:0;box-sizing:border-box;padding:9px;border:1px solid #41434b;border-radius:7px;background:#202127;color:#fff;font:inherit}.ue-service-manager-item>button:last-child{margin-top:6px}@media(max-width:560px){.ue-service-manager-item{grid-template-columns:78px minmax(0,1fr);gap:8px}.ue-service-manager-image{width:78px}.ue-service-manager-item>button:last-child{grid-column:2;justify-self:start}}
       .ue-media-manager{max-width:1500px;margin:0 auto 18px;padding:16px;border:1px solid #34363d;border-radius:12px;background:#1c1d23;color:#f4f4f5;display:grid;gap:18px}.ue-media-group{display:grid;gap:10px}.ue-media-group>strong{font-size:13px;color:#f4f4f5}.ue-media-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.ue-media-manager label{display:flex;flex-direction:column;gap:6px;color:#c9c9ce;font-size:12px;min-width:0}.ue-media-manager input{width:100%;min-width:0;box-sizing:border-box;background:#202127;border:1px solid #41434b;border-radius:7px;padding:10px;color:#fff;font:inherit}.ue-media-manager small{color:#92939b;font-size:11px}.ue-media-group>label{max-width:100%}
      .ue-feature-toggle{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px;border:1px solid #41434b;border-radius:8px;background:#202127;color:#c9c9ce;font-size:12px}
      .ue-feature-toggle button{min-width:58px;padding:7px 12px;border:1px solid #41434b;border-radius:7px;background:#252730;color:#c9c9ce;font-weight:700;cursor:pointer}
      .ue-feature-toggle button.is-on{background:#8bba72;color:#111;border-color:#8bba72}
       .ue-gallery-manager{max-width:1500px;margin:0 auto 18px;padding:16px;border:1px solid #34363d;border-radius:12px;background:#1c1d23;color:#f4f4f5}
       .ue-gallery-manager-heading{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:14px}.ue-gallery-manager-heading p{margin:5px 0 0;color:#a1a1aa;font-size:12px}.ue-gallery-manager-heading button{border:1px solid #8bba72;border-radius:8px;padding:10px 14px;background:#8bba72;color:#111;font-weight:700;cursor:pointer}.ue-gallery-manager-heading button:disabled{opacity:.5;cursor:not-allowed}
       .ue-gallery-manager-list{display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:12px}.ue-gallery-manager-item{display:flex;flex-direction:column;gap:7px;min-width:0;color:#d8dbe0;font-size:12px}.ue-gallery-manager-preview{display:grid;place-items:center;width:100%;aspect-ratio:4/3;overflow:hidden;border:1px dashed #59634f;border-radius:9px;background:#24262d;color:#d8dbe0;cursor:pointer}.ue-gallery-manager-preview img{width:100%;height:100%;object-fit:cover}.ue-gallery-manager-delete{align-self:flex-start;border:0;background:transparent;color:#fca5a5;font-size:11px;cursor:pointer}
       .ue-style-panel{max-width:1500px;margin:0 auto 18px;padding:16px;border:1px solid #34363d;border-radius:12px;background:#1c1d23}
       .ue-style-heading{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:14px}
       .ue-style-heading p{margin:5px 0 0;color:#a1a1aa;font-size:12px}
       .ue-style-heading>span{font-size:11px;color:#b8c5ad}
       .ue-style-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:13px}
       .ue-style-grid>label,.ue-font-style{display:flex;flex-direction:column;gap:7px;color:#c9c9ce;font-size:12px;min-width:0}
       .ue-style-grid input:not([type="color"]):not([type="range"]),.ue-style-grid select{width:100%;min-width:0;box-sizing:border-box;background:#202127;border:1px solid #41434b;border-radius:7px;padding:10px;color:#fff;font:inherit}
       .ue-style-grid input[type="color"]{width:100%;height:40px;padding:4px;background:#202127;border:1px solid #41434b;border-radius:7px}
       .ue-style-wide{grid-column:1/-1}
       .ue-font-style>div{display:flex;gap:8px}
       .ue-font-style button,.ue-remove-background{border:1px solid #41434b;border-radius:7px;background:#252730;color:#e7e7eb;padding:9px 17px;cursor:pointer}
       .ue-font-style button.is-active{background:#8bba72;color:#111;border-color:#8bba72;font-weight:700}
       .ue-background-picker{grid-column:span 2;display:flex;flex-direction:column;gap:8px;min-width:0}
       .ue-background-title{display:flex;flex-direction:column;gap:4px;color:#c9c9ce;font-size:12px}
       .ue-background-title small,.ue-overlay-control small{color:#92939b;font-size:11px}
       .ue-background-controls{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
       .ue-upload-background{display:inline-flex;align-items:center;padding:10px 15px;border-radius:7px;background:#8bba72;color:#111;font-weight:700;cursor:pointer}
       .ue-upload-background{border:0;cursor:pointer;font:inherit}
       .ue-background-thumb{width:72px;height:48px;object-fit:cover;border-radius:6px;border:1px solid #555}
       .ue-overlay-control{display:grid!important;grid-template-columns:1fr auto;align-items:center}
       .ue-overlay-control input{grid-column:1/-1;width:100%;accent-color:#8bba72}
       .ue-overlay-control small{grid-column:1/-1}

      .ue-crop-backdrop{position:fixed;inset:0;z-index:300;display:grid;place-items:center;padding:16px;background:#000b;backdrop-filter:blur(5px)}
      .ue-crop-dialog{width:min(520px,100%);max-height:min(92vh,850px);overflow:auto;padding:18px;border:1px solid #59634f;border-radius:16px;background:#1c1d23;color:#f4f4f5;box-shadow:0 24px 90px #000b}
      .ue-crop-heading{display:flex;justify-content:space-between;gap:12px;align-items:flex-start;margin-bottom:14px}.ue-crop-heading strong,.ue-crop-heading small{display:block}.ue-crop-heading small{margin-top:5px;color:#a1a1aa;font-size:12px}.ue-crop-heading button{border:0;background:transparent;color:#fff;font-size:28px;cursor:pointer}
      .ue-crop-frame{width:100%;max-height:360px;aspect-ratio:16/9;overflow:hidden;display:grid;place-items:center;background:#090a0d;border:1px solid #555;border-radius:10px;margin-bottom:16px}.ue-crop-frame.is-logo{aspect-ratio:1/1;max-width:280px;margin:0 auto 16px}.ue-crop-frame.is-card{aspect-ratio:4/3}.ue-crop-frame img{display:block;width:100%;height:100%;object-fit:cover;object-position:50% 50%;transform-origin:center;transition:transform .08s linear}.ue-crop-frame.is-logo img{object-fit:contain!important;transform:none!important}
      .ue-crop-control{display:grid;grid-template-columns:1fr auto;gap:8px;margin:12px 0;color:#ddd;font-size:13px}.ue-crop-control input{grid-column:1/-1;width:100%;accent-color:#8bba72}.ue-crop-actions{display:flex;justify-content:flex-end;gap:8px;margin-top:16px}.ue-crop-actions button{border:1px solid #6b805e;border-radius:8px;padding:11px 16px;background:#8bba72;color:#111;font-weight:700;cursor:pointer}.ue-crop-actions .ue-crop-reset{background:transparent;color:#eee;border-color:#555}
      .ue-structured-list{display:grid;gap:10px;margin:12px 0}.ue-structured-list-heading{display:flex;align-items:center;justify-content:space-between;gap:10px}.ue-structured-list-heading>span{font-weight:700;color:#e8e8eb}.ue-structured-list-heading button{border:1px solid #6b805e;border-radius:7px;padding:7px 10px;background:#293126;color:#d7e8cb;font:inherit;font-size:12px;cursor:pointer}.ue-structured-item{position:relative;display:grid;gap:8px;padding:12px;border:1px solid #34363d;border-radius:9px;background:#1c1d23}.ue-structured-object{display:grid;gap:8px}.ue-structured-delete{position:absolute;z-index:1;right:8px;top:8px;border:0;background:transparent;color:#f5a6a6;font:inherit;font-size:11px;cursor:pointer}.ue-structured-item>.ue-structured-object>.ue-field:first-child,.ue-structured-item>.ue-structured-object>.ue-structured-list:first-child{padding-right:54px}
      .ue-cv-manager{display:grid;gap:12px;margin:12px 0;padding:14px;border:1px solid #34363d;border-radius:10px;background:#1c1d23}.ue-cv-manager-heading{display:flex;align-items:flex-start;justify-content:space-between;gap:12px}.ue-cv-manager-heading strong{display:block;color:#f4f4f5}.ue-cv-manager-heading p{margin:4px 0 0;color:#a1a1aa;font-size:11px}.ue-cv-manager-heading button{flex:0 0 auto;border:1px solid #6b805e;border-radius:7px;padding:8px 10px;background:#293126;color:#d7e8cb;font:inherit;font-size:12px;cursor:pointer}.ue-cv-skills{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.ue-cv-skills label>span{display:block;margin-bottom:5px;color:#c9c9ce;font-size:11px}.ue-cv-skills label>div{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:6px}.ue-cv-skills input,.ue-cv-card input,.ue-cv-card textarea{width:100%;min-width:0;box-sizing:border-box;border:1px solid #41434b;border-radius:7px;padding:9px;background:#202127;color:#fff;font:inherit}.ue-cv-skills button,.ue-cv-card-heading button{border:0;background:transparent;color:#f5a6a6;font:inherit;font-size:11px;cursor:pointer}.ue-cv-card-list{display:grid;gap:10px}.ue-cv-card{display:grid;gap:10px;padding:12px;border:1px solid #41434b;border-radius:8px;background:#202127}.ue-cv-card-heading{display:flex;justify-content:space-between;gap:8px}.ue-cv-card-heading strong{color:#e8e8eb;font-size:12px}.ue-cv-card-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.ue-cv-card-grid label{display:grid;gap:5px;color:#c9c9ce;font-size:11px}.ue-cv-card-grid textarea{resize:vertical}.ue-cv-card-wide{grid-column:1/-1}@media(max-width:560px){.ue-cv-skills,.ue-cv-card-grid{grid-template-columns:1fr}.ue-cv-card-wide{grid-column:auto}}
      .ue-bp-manager{display:grid;gap:12px;margin:12px 0;padding:14px;border:1px solid #34363d;border-radius:10px;background:#1c1d23}.ue-bp-manager-heading{display:flex;align-items:flex-start;justify-content:space-between;gap:12px}.ue-bp-manager-heading strong{display:block;color:#f4f4f5}.ue-bp-manager-heading p{margin:4px 0 0;color:#a1a1aa;font-size:11px}.ue-bp-manager-heading button{flex:0 0 auto;border:1px solid #6b805e;border-radius:7px;padding:8px 10px;background:#293126;color:#d7e8cb;font:inherit;font-size:12px;cursor:pointer}.ue-bp-card-list{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.ue-bp-card,.ue-bp-product-card{display:grid;gap:9px;min-width:0;padding:12px;border:1px solid #41434b;border-radius:8px;background:#202127}.ue-bp-card-heading{display:flex;justify-content:space-between;gap:8px}.ue-bp-card-heading strong{color:#e8e8eb;font-size:12px}.ue-bp-card-heading button{border:0;background:transparent;color:#f5a6a6;font:inherit;font-size:11px;cursor:pointer}.ue-bp-card>label,.ue-bp-product-fields label{display:grid;gap:5px;color:#c9c9ce;font-size:11px}.ue-bp-card input,.ue-bp-card textarea,.ue-bp-product-fields input,.ue-bp-product-fields textarea{width:100%;min-width:0;box-sizing:border-box;border:1px solid #41434b;border-radius:7px;padding:9px;background:#202127;color:#fff;font:inherit}.ue-bp-product-card{grid-template-columns:130px minmax(0,1fr)}.ue-bp-product-card>.ue-bp-card-heading{grid-column:1/-1}.ue-bp-product-image{display:grid;place-items:center;width:130px;aspect-ratio:1/1;overflow:hidden;border:1px dashed #59634f;border-radius:8px;background:#24262d;color:#d8dbe0;cursor:pointer}.ue-bp-product-image img{width:100%;height:100%;object-fit:cover}.ue-bp-product-fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.ue-bp-product-fields label:nth-child(2){grid-column:1/-1}@media(max-width:700px){.ue-bp-card-list{grid-template-columns:1fr}.ue-bp-product-card{grid-template-columns:90px minmax(0,1fr)}.ue-bp-product-image{width:90px}.ue-bp-product-fields{grid-template-columns:1fr}}
       .ue-notice{max-width:1500px;margin:14px auto;color:#c9e8b7}@media(max-width:900px){.ue-media-grid{grid-template-columns:1fr}.ue-visual-layout{grid-template-columns:1fr!important}.ue-section-nav{position:static;display:flex;flex-direction:row;overflow:auto;width:100%}.ue-section-nav button{flex:0 0 44px;width:44px;height:44px}.ue-top{align-items:flex-start;flex-direction:column}.ue-meta{grid-template-columns:1fr}.ue-layout{grid-template-columns:1fr}.ue-preview{position:static}.ue-shell{padding:16px}.ue-style-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
      .ue-guide-picker{max-width:1500px;margin:20px auto 0;padding:16px;border:1px solid #34363d;border-radius:12px;background:#191a20}
      .ue-guide-heading{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:12px}
      .ue-guide-heading strong{font-size:14px}.ue-guide-heading p{margin:4px 0 0;color:#a1a1aa;font-size:12px}.ue-guide-heading>span{font-size:10px;letter-spacing:.1em;color:#a1a1aa}
      .ue-guide-grid{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:9px}
      .ue-guide-card{position:relative;display:flex;flex-direction:column;align-items:flex-start;gap:7px;min-width:0;min-height:104px;padding:13px;border:1px solid #41434b;border-radius:9px;background:#22242b;color:#f4f4f5;text-align:left;cursor:pointer}
      .ue-guide-card:hover{border-color:#8bba72}.ue-guide-card.is-selected{border:2px solid #8bba72;background:#293126;padding:12px}
      .ue-guide-card strong{font-size:12px}.ue-guide-card small{color:#b8bac3;font-size:11px;line-height:1.45}
      .ue-guide-check{display:grid;place-items:center;width:20px;height:20px;border-radius:50%;background:#383b42;color:#d8dbe0;font-size:13px}
      .ue-guide-card.is-selected .ue-guide-check{background:#8bba72;color:#111}
      .ue-mobile-tabs{display:none}
      .ue-mobile-actions{display:none}
      .ue-panel{display:grid;grid-template-columns:minmax(0,1fr);align-content:start}
      .ue-field{min-width:0;width:100%;box-sizing:border-box}.ue-field input,.ue-field textarea{display:block;min-width:0;max-width:100%;line-height:1.5}
      .ue-field textarea{resize:vertical;white-space:pre-wrap;overflow-wrap:anywhere}
      .ue-layout{grid-template-columns:minmax(300px,.85fr) minmax(0,1.15fr)}
      @media(max-width:1100px){.ue-guide-grid{grid-template-columns:repeat(3,minmax(0,1fr))}}
      @media(max-width:900px){.ue-guide-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
      @media(max-width:720px){
        .ue-shell{padding:14px 12px 92px}
        .ue-top{gap:12px}
        .ue-top h1{font-size:23px;line-height:1.2}
        .ue-top p{font-size:13px;margin:5px 0 0}
        .ue-persistent-bar .ue-actions{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));width:100%;gap:6px}
        .ue-persistent-bar .ue-actions button{width:100%;min-width:0;padding:7px 4px;font-size:11px}
        @media(max-width:560px){.ue-style-grid{grid-template-columns:1fr}.ue-style-wide,.ue-background-picker{grid-column:auto}.ue-style-heading{align-items:flex-start;flex-direction:column}}
       .ue-guide-picker{margin-top:14px;padding:12px}
        .ue-guide-grid{display:flex;overflow-x:auto;gap:8px;padding:1px 1px 7px;scroll-snap-type:x mandatory;overscroll-behavior-x:contain}
        .ue-guide-card{flex:0 0 min(78vw,245px);min-height:92px;scroll-snap-align:start;padding:11px}
        .ue-guide-card.is-selected{padding:10px}
        .ue-guide-card strong{font-size:13px}
        .ue-guide-card small{font-size:11px}
        .ue-guide-heading p{font-size:11px;max-width:250px}
        .ue-meta{grid-template-columns:1fr;gap:10px;margin:14px auto}
        .ue-meta label{gap:5px}
        .ue-meta input,.ue-meta select{min-height:43px}
        .ue-layout{display:block;margin-top:12px}
        .ue-mobile-tabs{display:grid;grid-template-columns:1fr 1fr;gap:5px;padding:4px;background:#1c1d23;border:1px solid #34363d;border-radius:10px;margin:12px 0}
        .ue-mobile-tabs button{border:0;border-radius:7px;background:transparent;color:#b8bac3;padding:10px;font:inherit;font-size:13px;font-weight:600}
        .ue-mobile-tabs button.is-active{background:#8bba72;color:#111}
        .ue-mobile-hidden{display:none!important}
        .ue-panel,.ue-preview{padding:13px;border-radius:10px}
        .ue-panel h2{font-size:16px}
        .ue-hint{font-size:12px;line-height:1.5}
        .ue-field{margin:12px 0;font-size:13px}
        .ue-field input,.ue-field textarea{font-size:16px;padding:11px;min-height:43px}
        .ue-field textarea{min-height:92px}
        .ue-preview{position:static;margin:0}
        .ue-preview-frame{max-height:none;min-height:65vh;overflow:auto}
        .ue-mobile-actions{position:fixed;z-index:50;left:0;right:0;bottom:0;display:grid;grid-template-columns:1fr 1fr;gap:8px;padding:10px 12px calc(10px + env(safe-area-inset-bottom));background:rgba(16,17,20,.96);border-top:1px solid #34363d;backdrop-filter:blur(12px)}
        .ue-mobile-actions button{min-height:44px;border:1px solid #56604e;border-radius:8px;padding:10px 8px;background:#8bba72;color:#111;font-weight:700;font-size:12px}
        .ue-mobile-actions button:disabled{opacity:.5}
        .ue-notice{font-size:12px;margin-bottom:10px}
      }
        :global(.ue-bp-item-summary.is-text-only){grid-template-columns:minmax(0,1fr) auto}
        :global(.ue-bp-thumbnail.is-square){height:112px}
        :global(.ue-menu-category-list){display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,340px),1fr));gap:12px}
        :global(.ue-menu-category-card){display:grid;align-content:start;gap:12px;min-width:0;padding:14px;border:1px solid #3b3e47;border-radius:8px;background:#1e2026}
        :global(.ue-menu-category-heading){display:flex;justify-content:space-between;align-items:center;gap:10px;padding-bottom:10px;border-bottom:1px solid #393c44}
        :global(.ue-menu-category-heading>div){display:grid;gap:4px;min-width:0}
        :global(.ue-menu-category-heading>div>strong){color:#aeb8a6;font-size:10px;text-transform:uppercase}
        :global(.ue-menu-category-heading>div>span){color:#f0f0f2;font-size:15px;font-weight:650;overflow-wrap:anywhere}
        :global(.ue-menu-items-list){display:grid;gap:9px}
        :global(.ue-menu-manager .ue-bp-item-summary){grid-template-columns:88px minmax(0,1fr) auto;gap:10px;align-items:start}
        :global(.ue-menu-manager .ue-bp-thumbnail){width:88px;height:88px}
        :global(.ue-menu-manager .ue-bp-card-actions){display:flex;align-items:center;flex-wrap:wrap;gap:5px;min-width:0}
        :global(.ue-menu-category-card>.ue-bp-add){width:100%;justify-self:stretch}
        :global(.ue-menu-featured){justify-self:start;padding:3px 7px;border-radius:4px;background:#394a32;color:#dcedce;font-size:10px;font-weight:700}
        :global(.ue-menu-feature-toggle){display:flex!important;flex-direction:row;align-items:center;gap:8px;grid-column:1/-1;padding:8px 10px;border:1px solid #41454f;border-radius:5px;background:#1a1c22;color:#e3e5e9;font-size:12px}
        :global(.ue-menu-feature-toggle input){width:16px;min-height:16px;height:16px;margin:0;accent-color:#8bba72}
        :global(.ue-menu-editor-copy){grid-template-rows:auto auto auto 1fr!important}
        :global(.ue-menu-editor-title-row){display:flex!important;align-items:flex-start!important;justify-content:space-between!important;gap:10px!important;width:100%!important;min-width:0!important}
        :global(.ue-menu-editor-title-row>span){flex:1 1 auto!important;min-width:0!important;max-width:100%!important;line-height:1.25!important;overflow-wrap:break-word!important;word-break:normal!important}
        :global(.ue-menu-editor-price){flex:0 0 auto!important;min-width:64px!important;margin:0!important;font-weight:800!important;text-align:right!important;white-space:nowrap!important}
        :global(.ue-menu-editor-description){grid-column:1/-1!important;width:100%!important;margin:0!important}
        :global(.ue-menu-manager .ue-menu-editor-description){overflow-wrap:break-word!important;word-break:normal!important}
        @media(max-width:600px){:global(.ue-menu-category-card){padding:11px}:global(.ue-menu-category-heading){align-items:flex-start;flex-direction:column}:global(.ue-menu-category-heading>.ue-bp-card-actions){align-self:flex-end}:global(.ue-menu-manager .ue-bp-item-summary){grid-template-columns:88px minmax(0,1fr)!important;gap:9px!important}:global(.ue-menu-manager .ue-bp-thumbnail){width:88px!important;height:88px!important}:global(.ue-menu-manager .ue-bp-card-actions){grid-column:1/-1!important;grid-row:auto!important;justify-self:start!important}:global(.ue-menu-editor-copy){grid-column:2!important;grid-row:1!important}:global(.ue-menu-editor-title-row>span){max-width:100%!important;overflow-wrap:break-word!important;word-break:normal!important}:global(.ue-menu-editor-price){min-width:64px!important}}
        @media(max-width:360px){:global(.ue-menu-editor-title-row){flex-wrap:wrap!important;gap:4px 8px!important}:global(.ue-menu-editor-title-row>span){flex:1 1 100%!important;max-width:100%!important}}
      .ue-style-panel{max-width:1500px;margin:12px auto 18px;padding:16px;border:1px solid #34363d;border-radius:12px;background:#191a20}
      .ue-style-heading{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:12px}
      .ue-style-heading strong{font-size:14px}.ue-style-heading p{margin:4px 0 0;color:#a1a1aa;font-size:12px}.ue-style-heading>span{font-size:11px;color:#cbd5c0}
      .ue-style-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}
      .ue-style-grid label{display:flex;flex-direction:column;gap:6px;color:#c9c9ce;font-size:12px;min-width:0}
      .ue-style-grid input,.ue-style-grid select{box-sizing:border-box;width:100%;min-width:0;min-height:40px;border:1px solid #41434b;border-radius:7px;background:#202127;color:#fff;padding:8px;font:inherit}
      .ue-style-grid input[type="color"]{padding:4px;height:40px}
      .ue-style-grid small{color:#92939b;font-size:10px;line-height:1.4}.ue-style-wide{grid-column:span 2}
      @media(max-width:720px){.ue-style-panel{padding:12px;margin:12px auto}.ue-style-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.ue-style-wide{grid-column:1/-1}.ue-style-grid input,.ue-style-grid select{min-height:43px;font-size:14px}}
      .ue-persistent-bar{position:sticky;top:0;z-index:120;max-width:none;width:100%;box-sizing:border-box;padding:10px max(18px,calc((100vw - 1500px)/2));margin:-28px 0 14px;background:rgba(16,17,20,.96);border-bottom:1px solid #34363d;backdrop-filter:blur(14px)}
      .ue-persistent-bar .ue-brand h1{font-size:20px;margin:2px 0}.ue-persistent-bar .ue-brand p{font-size:11px;margin:0}.ue-persistent-bar .ue-actions{flex-wrap:nowrap}.ue-persistent-bar .ue-actions button{white-space:nowrap;min-height:40px;padding:9px 13px}.ue-persistent-bar .ue-dashboard{background:#252832;color:#f4f4f5;border-color:#454956}
      .ue-floating-workspace{position:fixed;z-index:110;left:50%;bottom:14px;transform:translateX(-50%);width:min(1100px,calc(100vw - 32px));max-height:60vh;display:flex;flex-direction:column;overflow:hidden;border:1px solid #59616d;border-radius:15px;background:rgba(25,27,33,.97);box-shadow:0 18px 70px #000b;backdrop-filter:blur(18px)}
      .ue-workspace-tabs{flex:0 0 auto;display:flex;align-items:stretch;gap:5px;padding:8px;border-bottom:1px solid #3c414b}.ue-workspace-tabs button{display:flex;align-items:center;justify-content:center;gap:7px;min-width:76px;padding:9px 13px;border:1px solid transparent;border-radius:9px;background:transparent;color:#cbd0d8;font:inherit;cursor:pointer}.ue-workspace-tabs button span{font-size:18px}.ue-workspace-tabs button small{font-size:11px}.ue-workspace-tabs button.is-active{background:#303b2d;border-color:#718b62;color:#e6f4dc}.ue-workspace-tabs .ue-workspace-hide{margin-left:auto;min-width:38px;font-size:22px}.ue-workspace-body{overflow:auto;padding:4px 14px 12px;overscroll-behavior:contain}.ue-workspace-body .ue-category-picker,.ue-workspace-body .ue-style-panel{max-width:none;margin:8px 0;padding:10px}.ue-workspace-body .ue-category-heading{margin-bottom:8px}.ue-workspace-body .ue-category-card{min-height:65px}.ue-workspace-body .ue-meta{max-width:none;margin:8px 0;grid-template-columns:1fr 1fr 180px}.ue-tab-help{padding:16px;color:#e7e9ee}.ue-tab-help p{max-width:720px;color:#b7bec9;font-size:13px;line-height:1.55}.ue-tab-help button{border:1px solid #56604e;border-radius:8px;padding:9px 12px;background:#8bba72;color:#111;font-weight:700}.ue-reopen-workspace{position:fixed;z-index:111;left:50%;bottom:14px;transform:translateX(-50%);display:flex;align-items:center;gap:8px;padding:11px 18px;border:1px solid #718b62;border-radius:999px;background:#202a1e;color:#e6f4dc;box-shadow:0 8px 30px #0009;font-weight:700;cursor:pointer}
      .ue-layout.ue-visual-layout{display:block!important;max-width:1500px;margin:14px auto 0}.ue-section-nav{display:none!important}.ue-canvas{width:100%;box-sizing:border-box}.ue-preview-frame{max-height:none!important;overflow:visible!important}
      @media(max-width:720px){.ue-persistent-bar{margin:-16px 0 10px;padding:9px 10px;gap:8px;align-items:center}.ue-persistent-bar .ue-brand h1{font-size:16px}.ue-persistent-bar .ue-brand small{font-size:8px}.ue-persistent-bar .ue-brand p{display:none}.ue-persistent-bar .ue-actions{gap:5px}.ue-persistent-bar .ue-actions button{min-height:37px;padding:7px 8px;font-size:11px}.ue-persistent-bar .ue-actions button span{display:none}.ue-floating-workspace{width:calc(100vw - 16px);bottom:calc(8px + env(safe-area-inset-bottom));max-height:60vh;border-radius:13px}.ue-workspace-tabs{gap:2px;padding:6px}.ue-workspace-tabs button{min-width:0;flex:1;flex-direction:column;gap:2px;padding:7px 3px}.ue-workspace-tabs button span{font-size:17px}.ue-workspace-tabs button small{font-size:9px}.ue-workspace-tabs .ue-workspace-hide{flex:0 0 34px;margin-left:0}.ue-workspace-body{padding:3px 8px 9px}.ue-workspace-body .ue-meta{grid-template-columns:1fr}.ue-category-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.ue-category-card{min-height:72px}.ue-category-card small{font-size:10px}.ue-canvas{padding:8px}.ue-preview-frame{min-height:55vh}}
      @media(max-width:380px){
        .ue-shell{padding-left:9px;padding-right:9px}
        .ue-top h1{font-size:21px}
        .ue-guide-card{flex-basis:82vw}
        .ue-slug{gap:5px}
        .ue-slug span{font-size:11px}
      }
      :global(.ue-bp-manager){max-width:none;margin:12px 0;padding:16px;border-color:#40434d;border-radius:10px;background:#1a1c22}
      :global(.ue-bp-manager-heading){display:flex;justify-content:space-between;align-items:center;gap:12px;padding-bottom:12px;border-bottom:1px solid #373a43}
      :global(.ue-bp-manager-heading strong){font-size:14px}
      :global(.ue-bp-manager-heading p){font-size:12px}
      :global(.ue-bp-manager-heading>span){flex:0 0 auto;color:#aeb8a6;font-size:11px}
      :global(.ue-bp-card-list){display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
      :global(.ue-bp-item-card){display:grid;align-content:start;gap:12px;min-width:0;padding:12px;border:1px solid #3b3e47;border-radius:8px;background:#22242b}
      :global(.ue-bp-item-summary){display:grid;grid-template-columns:112px minmax(0,1fr) auto;align-items:start;gap:12px;min-width:0}
      :global(.ue-bp-thumbnail){display:grid;place-items:center;width:112px;height:96px;overflow:hidden;border:1px solid #4b4f59;border-radius:6px;background:#191b20;color:#d0d5dd;font:inherit;font-size:11px;cursor:pointer}
      :global(.ue-bp-manager[aria-label="Layanan usaha"] .ue-bp-thumbnail){height:84px}
      :global(.ue-bp-thumbnail img){display:block;width:100%;height:100%;object-fit:cover}
      :global(.ue-bp-thumbnail:hover){border-color:#9bbf84}
      :global(.ue-bp-item-copy){display:grid;gap:4px;min-width:0;color:#e8e8eb}
      :global(.ue-bp-item-copy>strong){color:#aeb8a6;font-size:10px;text-transform:uppercase}
      :global(.ue-bp-item-copy>span){font-size:14px;font-weight:650;overflow-wrap:anywhere}
      :global(.ue-bp-item-copy p){display:-webkit-box;overflow:hidden;-webkit-box-orient:vertical;-webkit-line-clamp:2;margin:0;color:#aeb1ba;font-size:11px;line-height:1.45;overflow-wrap:anywhere}
      :global(.ue-bp-card-actions){display:flex;align-items:center;gap:5px}
      :global(.ue-bp-card-actions button){min-height:32px;padding:6px 9px;border:1px solid #555b66;border-radius:5px;background:#2c3038;color:#f2f3f5;font:inherit;font-size:11px;font-weight:650;cursor:pointer}
      :global(.ue-bp-card-actions button:hover){border-color:#9bbf84}
      :global(.ue-bp-card-actions button.is-danger){border-color:#614247;background:#35262a;color:#ffc8c8}
      :global(.ue-bp-item-fields){display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;padding-top:12px;border-top:1px solid #393c44}
      :global(.ue-bp-item-fields label){display:grid;gap:5px;min-width:0;color:#d0d2d8;font-size:11px;font-weight:600}
      :global(.ue-bp-item-fields label.is-wide){grid-column:1/-1}
      :global(.ue-bp-item-fields input),:global(.ue-bp-item-fields select),:global(.ue-bp-item-fields textarea){width:100%;min-width:0;box-sizing:border-box;min-height:38px;padding:8px 10px;border:1px solid #484c56;border-radius:5px;background:#191b20;color:#f5f5f6;font:inherit;font-size:12px}
      :global(.ue-bp-item-fields textarea){min-height:82px;resize:vertical;line-height:1.5}
      :global(.ue-bp-add){justify-self:start;min-height:38px;padding:8px 13px;border:1px solid #738b64;border-radius:5px;background:#293326;color:#e2f0d8;font:inherit;font-size:12px;font-weight:700;cursor:pointer}
      :global(.ue-bp-add:hover){background:#34432e}
      @media(max-width:900px){:global(.ue-bp-card-list){grid-template-columns:1fr}}
      @media(max-width:600px){:global(.ue-bp-manager){padding:12px}:global(.ue-bp-manager-heading){align-items:flex-start}:global(.ue-bp-item-summary){grid-template-columns:92px minmax(0,1fr);gap:9px}:global(.ue-bp-thumbnail){width:92px;height:82px}:global(.ue-bp-manager[aria-label="Layanan usaha"] .ue-bp-thumbnail){height:70px}:global(.ue-bp-card-actions){grid-column:2;grid-row:2}:global(.ue-bp-item-fields){grid-template-columns:1fr}:global(.ue-bp-item-fields label.is-wide){grid-column:auto}:global(.ue-bp-add){width:100%}}
      .ue-identity-panel{max-width:1500px;margin:12px auto 16px;padding:14px 16px;border:1px solid #343944;border-radius:8px;background:#191b20}
      .ue-identity-heading{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:10px;color:#f4f4f5}
      .ue-identity-heading strong{font-size:13px}.ue-identity-heading span{color:#aeb8a6;font-size:12px}
      .ue-identity-fields{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr) minmax(180px,.55fr);gap:12px;align-items:end}
      .ue-identity-fields>label{display:grid;gap:6px;min-width:0;color:#d0d2d8;font-size:11px;font-weight:650}
      .ue-identity-fields input,.ue-identity-fields select{width:100%;min-width:0;min-height:40px;box-sizing:border-box;padding:8px 10px;border:1px solid #484c56;border-radius:5px;background:#111318;color:#f5f5f6;font:inherit;font-size:13px}
      .ue-identity-fields .ue-slug{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:8px}.ue-identity-fields .ue-slug span{color:#aeb1ba;font-size:11px;white-space:nowrap}
      .ue-inline-editor{width:min(760px,calc(100vw - 28px));max-height:82vh;overflow:auto}
      .ue-editor-dialog-heading{display:flex;justify-content:space-between;align-items:flex-start;gap:14px;margin-bottom:12px}.ue-editor-dialog-heading>div{display:grid;gap:4px}.ue-editor-dialog-heading strong{font-size:15px}.ue-editor-dialog-heading span,.ue-editor-dialog-heading small{color:#aeb1ba;font-size:12px}.ue-editor-dialog-heading button{flex:0 0 auto}
      .ue-text-content-label{display:grid;gap:6px;color:#d0d2d8;font-size:12px;font-weight:650}.ue-text-content-label textarea{width:100%;box-sizing:border-box;min-height:74px;padding:10px;border:1px solid #484c56;border-radius:5px;background:#111318;color:#f5f5f6;font:inherit;font-size:14px;line-height:1.5;resize:vertical}
      .ue-text-controls{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin-top:12px}.ue-text-controls>label,.ue-text-format-group{display:grid;align-content:start;gap:6px;min-width:0;color:#d0d2d8;font-size:11px;font-weight:650}
      .ue-text-controls select,.ue-text-controls input[type="number"]{width:100%;min-width:0;min-height:38px;box-sizing:border-box;padding:7px 9px;border:1px solid #484c56;border-radius:5px;background:#111318;color:#f5f5f6;font:inherit;font-size:12px}
      .ue-text-color-control{display:flex;align-items:center;gap:8px;min-height:38px}.ue-text-color-control input{width:42px;height:36px;padding:3px;border:1px solid #484c56;border-radius:5px;background:#111318}.ue-text-color-control span{overflow:hidden;color:#aeb1ba;font-size:10px;text-overflow:ellipsis;white-space:nowrap}
      .ue-text-format-group>div{display:flex;gap:5px}.ue-text-format-group button{min-width:38px;min-height:38px;padding:6px 10px;border:1px solid #484c56;border-radius:5px;background:#111318;color:#f5f5f6;font:inherit;cursor:pointer}.ue-text-format-group button.is-active{border-color:#8bba72;background:#293326;color:#e2f0d8}
      .ue-text-contrast-note{display:block;margin-top:10px;color:#aeb1ba;font-size:11px;line-height:1.45}
      .ue-editor-dialog-actions{display:flex;justify-content:flex-end;gap:8px;margin-top:14px}.ue-editor-dialog-actions button{min-height:38px;padding:8px 13px;border:1px solid #738b64;border-radius:5px;background:#8bba72;color:#111;font:inherit;font-size:12px;font-weight:700;cursor:pointer}.ue-editor-dialog-actions button.ue-crop-reset{border-color:#484c56;background:#20232a;color:#e5e7eb}
      .ue-image-editor{width:min(760px,100%)}.ue-image-editor .ue-crop-frame{max-height:300px;min-height:170px;margin:0 auto 12px}.ue-image-editor .ue-crop-frame img{filter:var(--image-filter,none)}.ue-image-editor .ue-crop-frame>span{padding:18px;color:#aeb1ba;text-align:center;font-size:12px}
      .ue-image-control-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.ue-image-control-grid label{display:grid;grid-template-columns:1fr auto;align-items:center;gap:6px;color:#d0d2d8;font-size:11px}.ue-image-control-grid label select{grid-column:1/-1;width:100%;min-height:38px;box-sizing:border-box;padding:8px 10px;border:1px solid #484c56;border-radius:5px;background:#111318;color:#f5f5f6;font:inherit;font-size:12px}.ue-image-control-grid label input[type="range"]{grid-column:1/-1;width:100%;accent-color:#8bba72}.ue-image-control-grid label strong{color:#aeb8a6;font-size:11px}
      @media(max-width:900px){.ue-identity-fields{grid-template-columns:repeat(2,minmax(0,1fr))}.ue-identity-fields>label:last-child{grid-column:1/-1}}
      @media(max-width:600px){.ue-identity-panel{margin:10px 0;padding:12px}.ue-identity-heading{align-items:flex-start;flex-direction:column;gap:4px}.ue-identity-fields{grid-template-columns:1fr;gap:9px}.ue-identity-fields>label:last-child{grid-column:auto}.ue-text-controls{grid-template-columns:repeat(2,minmax(0,1fr))}.ue-text-controls>label:first-child{grid-column:1/-1}.ue-image-control-grid{grid-template-columns:1fr}.ue-editor-dialog-actions{display:grid;grid-template-columns:1fr 1fr}.ue-editor-dialog-actions button:last-child{grid-column:1/-1}}
    `}</style>
  </main>
}
