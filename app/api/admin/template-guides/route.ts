import { NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"
import { isTemplateMasterDefinition, resolveTemplateMaster } from "@/lib/templates/master"
export const runtime = "nodejs"
const KEYS = ["business-profile","personal-cv","digital-menu","product-catalog","creative-portfolio","gallery-photo"] as const
const THEMES = ["dark","light","colorful"] as const
async function admin() {
 const supabase = await createClient()
 const {data:{user},error} = await supabase.auth.getUser()
 if(error || !user) return {error:NextResponse.json({error:"Silakan login kembali."},{status:401})}
 const {data:isAdmin,error:adminError} = await supabase.rpc("is_admin")
 if(adminError || !isAdmin) return {error:NextResponse.json({error:"Akses Admin tidak diizinkan."},{status:403})}
 return {supabase,user}
}
export async function GET(request:Request) {
 const auth = await admin()
 if("error" in auth) return auth.error
 const key = new URL(request.url).searchParams.get("key")
 if(!key || !KEYS.includes(key as typeof KEYS[number])) return NextResponse.json({error:"Template key tidak valid."},{status:400})
 const {data,error} = await auth.supabase.from("template_guides").select("template_key,content,theme_key,updated_at").eq("template_key",key).maybeSingle()
 if(error) return NextResponse.json({error:error.message},{status:400})
 const savedContent = data?.content && typeof data.content === "object" && !Array.isArray(data.content)
  ? data.content as Record<string, unknown>
  : {}
 const masterDefinition = resolveTemplateMaster(key as typeof KEYS[number], savedContent.masterDefinition)
 return NextResponse.json({guide:data,masterDefinition})
}
export async function PUT(request:Request) {
 const auth = await admin()
 if("error" in auth) return auth.error
 let body:Record<string,unknown>
 try { body=await request.json() } catch { return NextResponse.json({error:"JSON tidak valid."},{status:400}) }
 const key=typeof body.templateKey==="string"?body.templateKey:""
 const masterDefinition=body.masterDefinition
 const content=body.content
 if(!KEYS.includes(key as typeof KEYS[number])) return NextResponse.json({error:"Template key tidak valid."},{status:400})
 if(!isTemplateMasterDefinition(masterDefinition,key as typeof KEYS[number])) return NextResponse.json({error:"Definisi Master Template tidak lengkap atau tidak sesuai key."},{status:400})
 if(!THEMES.includes(masterDefinition.theme.defaultPreset as typeof THEMES[number])) return NextResponse.json({error:"Preset theme Master tidak valid."},{status:400})
 if(!content || typeof content!=="object" || Array.isArray(content)) return NextResponse.json({error:"Konten harus berupa objek JSON."},{status:400})
 const {data:existing,error:existingError}=await auth.supabase.from("template_guides").select("content").eq("template_key",key).maybeSingle()
 if(existingError) return NextResponse.json({error:existingError.message},{status:400})
 const previousContent=existing?.content && typeof existing.content==="object" && !Array.isArray(existing.content) ? existing.content as Record<string,unknown> : {}
 const savedContent={...(content as Record<string,unknown>),masterDefinition,masterTemplateVersion:4,qaRuns:Array.isArray(previousContent.qaRuns)?previousContent.qaRuns:[],masterApproval:null}
 if(JSON.stringify(savedContent).length>2000000) return NextResponse.json({error:"Master, contoh, dan QA evidence maksimal 2 MB."},{status:413})
 const {data,error}=await auth.supabase.from("template_guides").upsert({template_key:key,content:savedContent,theme_key:masterDefinition.theme.defaultPreset,updated_at:new Date().toISOString(),updated_by:auth.user.id},{onConflict:"template_key"}).select("template_key,content,theme_key,updated_at").single()
 if(error) return NextResponse.json({error:error.message},{status:400})
 return NextResponse.json({guide:data,masterDefinition})
}
