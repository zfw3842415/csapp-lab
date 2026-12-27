import { type ReactNode, type ComponentProps } from 'react'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipTrigger, TooltipContent } from '@/components/ui/tooltip'
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { cn } from '@/lib/utils'
export function Tool({label,children,className,tip,...props}:ComponentProps<typeof Button>&{label:string;tip?:string}){
  return <Tooltip><TooltipTrigger asChild><Button type="button" size="icon" variant="ghost" className={cn('tool',className)} aria-label={label} {...props}>{children}</Button></TooltipTrigger><TooltipContent sideOffset={5}>{tip??label}</TooltipContent></Tooltip>
}
export function Pane({open,title,description,className,close,children,hideHeading=false}:{open:boolean;title:string;description?:string;className?:string;close:()=>void;children:ReactNode;hideHeading?:boolean}){
  return <Dialog open={open} onOpenChange={v=>{if(!v)close()}}>
    <DialogContent className={cn('pane',className)}>
      <div className={hideHeading?'sr-only':'pane-heading'}><DialogTitle>{title}</DialogTitle>{description?<DialogDescription>{description}</DialogDescription>:<DialogDescription className="sr-only">{title}</DialogDescription>}</div>
      {children}
    </DialogContent>
  </Dialog>
}
export function ProgressBar({done,total}:{done:number;total:number}){
  return <div role="progressbar" className="progress-line" aria-label="学习进度" aria-valuenow={done} aria-valuemin={0} aria-valuemax={total}><span style={{width:(100*done/Math.max(1,total))+'%'}}/></div>
}
export function Logo(){
  return <svg viewBox="0 0 40 40" className="brand-mark" fill="none" aria-hidden="true">
  <path d="M2 23 20 32 38 23V28L20 37 2 28Z" fill="#02419d"/>
  <path d="M2 16 20 25 38 16V21L20 30 2 21Z" fill="#006aea"/>
  <path d="M2 11 20 2 38 11 20 20Z" fill="#2195ff"/>
  <path d="M2 11 20 20 38 11V14L20 23 2 14Z" fill="#0966cf"/>
  <path d="m9.5 11 10.5-5.3L30.5 11 20 16.3Z" fill="#fff"/>
  <path d="m14 11 6-3 6 3-6 3Z" fill="#2195ff"/>
</svg>
}
