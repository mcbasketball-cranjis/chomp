// Native macOS Liquid Glass. No private selectors or simulated CSS blur.
#import <AppKit/AppKit.h>
#import <node_api.h>
#import <objc/runtime.h>
#include <cstring>
#include <cmath>

static char GlassKey,LoupeKey;
@interface ChompLoupeHost : NSView
@end
@implementation ChompLoupeHost
- (NSView *)hitTest:(NSPoint)point { return nil; }
@end

static napi_value NapiBool(napi_env env, bool value) {
  napi_value result; napi_get_boolean(env, value, &result); return result;
}
static bool Supported() {
  if (@available(macOS 26.0, *)) return NSClassFromString(@"NSGlassEffectView") != Nil;
  return false;
}
static napi_value IsSupported(napi_env env, napi_callback_info info) {
  return NapiBool(env, Supported());
}
static napi_value Apply(napi_env env, napi_callback_info info) {
  if (!Supported() || ![NSThread isMainThread]) return NapiBool(env, false);
  size_t argc=1; napi_value arg; napi_get_cb_info(env,info,&argc,&arg,nullptr,nullptr);
  bool buffer=false; void *data=nullptr; size_t length=0;
  if (argc!=1 || napi_is_buffer(env,arg,&buffer)!=napi_ok || !buffer ||
      napi_get_buffer_info(env,arg,&data,&length)!=napi_ok || length!=sizeof(void *)) {
    napi_throw_type_error(env,nullptr,"Expected Electron NSView handle"); return nullptr;
  }
  void *pointer=nullptr; std::memcpy(&pointer,data,sizeof(pointer));
  if (!pointer) return NapiBool(env,false);
  @autoreleasepool {
    if (@available(macOS 26.0, *)) {
      NSView *handle=(__bridge NSView *)pointer;
      NSWindow *window=handle.window;
      NSView *container=window.contentView;
      if (!window || !container) return NapiBool(env,false);
      NSView *existing=objc_getAssociatedObject(container,&GlassKey);
      if (NSWorkspace.sharedWorkspace.accessibilityDisplayShouldReduceTransparency) {
        [existing removeFromSuperview]; objc_setAssociatedObject(container,&GlassKey,nil,OBJC_ASSOCIATION_RETAIN_NONATOMIC);
        return NapiBool(env,false);
      }
      if (existing && existing.superview==container) return NapiBool(env,true);
      NSRect bounds=container.bounds;const CGFloat height=48;NSRect frame=NSMakeRect(NSMinX(bounds),container.isFlipped?NSMinY(bounds):NSMaxY(bounds)-height,NSWidth(bounds),height);
      NSGlassEffectView *glass=[[NSClassFromString(@"NSGlassEffectView") alloc] initWithFrame:frame];
      glass.cornerRadius=0;
      glass.autoresizingMask=NSViewWidthSizable|(container.isFlipped?NSViewMaxYMargin:NSViewMinYMargin);
      // Insert below Chromium's web contents; pointer events stay in Chromium.
      [container addSubview:glass positioned:NSWindowBelow relativeTo:nil];
      objc_setAssociatedObject(container,&GlassKey,glass,OBJC_ASSOCIATION_RETAIN_NONATOMIC);
      window.opaque=NO; window.backgroundColor=NSColor.clearColor;
      return NapiBool(env,true);
    }
  }
  return NapiBool(env,false);
}
// A native glass-backed overlay above the web contents. Exact pixel grid and
// swatches are provided as a raster by the renderer, not refracted glass.
static napi_value SetLoupe(napi_env env,napi_callback_info info){
  if(!Supported()||![NSThread isMainThread])return NapiBool(env,false);
  size_t argc=5;napi_value argv[5];napi_get_cb_info(env,info,&argc,argv,nullptr,nullptr);
  if(argc<1)return NapiBool(env,false);
  void *data=nullptr;size_t len=0;bool isBuffer=false;
  if(napi_is_buffer(env,argv[0],&isBuffer)!=napi_ok||!isBuffer||napi_get_buffer_info(env,argv[0],&data,&len)!=napi_ok||len!=sizeof(void *))return NapiBool(env,false);
  void *pointer=nullptr;std::memcpy(&pointer,data,sizeof(pointer));if(!pointer)return NapiBool(env,false);
  @autoreleasepool{
    if(@available(macOS 26.0,*)){
      NSView *handle=(__bridge NSView *)pointer;NSView *container=handle.window.contentView;if(!container)return NapiBool(env,false);
      ChompLoupeHost *host=objc_getAssociatedObject(container,&LoupeKey);
      if(argc==1||NSWorkspace.sharedWorkspace.accessibilityDisplayShouldReduceTransparency){[host removeFromSuperview];objc_setAssociatedObject(container,&LoupeKey,nil,OBJC_ASSOCIATION_RETAIN_NONATOMIC);return NapiBool(env,false);}
      double x=0,y=0,size=0;void *png=nullptr;size_t pngSize=0;
      if(argc!=5||napi_get_value_double(env,argv[1],&x)!=napi_ok||napi_get_value_double(env,argv[2],&y)!=napi_ok||napi_get_value_double(env,argv[3],&size)!=napi_ok||napi_get_buffer_info(env,argv[4],&png,&pngSize)!=napi_ok||pngSize>512*1024||size!=188||!std::isfinite(x)||!std::isfinite(y))return NapiBool(env,false);
      NSImage *image=[[NSImage alloc] initWithData:[NSData dataWithBytes:png length:pngSize]];if(!image)return NapiBool(env,false);
      NSRect webRect=[handle convertRect:NSMakeRect(x,handle.isFlipped?y:handle.bounds.size.height-y-size,size,size) toView:container];
      if(!host){
        host=[[ChompLoupeHost alloc] initWithFrame:webRect];
        // Circular native lens behind the exact-pixel grid.
        NSGlassEffectView *glass=[[NSClassFromString(@"NSGlassEffectView") alloc] initWithFrame:NSMakeRect(26,52,136,136)];
        glass.cornerRadius=68;
        NSImageView *content=[[NSImageView alloc] initWithFrame:host.bounds];content.imageScaling=NSImageScaleAxesIndependently;content.autoresizingMask=NSViewWidthSizable|NSViewHeightSizable;
        [host addSubview:glass];[host addSubview:content positioned:NSWindowAbove relativeTo:glass];[container addSubview:host positioned:NSWindowAbove relativeTo:nil];
        objc_setAssociatedObject(container,&LoupeKey,host,OBJC_ASSOCIATION_RETAIN_NONATOMIC);
      }
      host.frame=webRect;NSImageView *content=(NSImageView *)host.subviews.lastObject;content.image=image;
      return NapiBool(env,true);
    }
  }
  return NapiBool(env,false);
}
NAPI_MODULE_INIT() {
  napi_property_descriptor properties[]={
    {"isSupported",nullptr,IsSupported,nullptr,nullptr,nullptr,napi_default,nullptr},
    {"apply",nullptr,Apply,nullptr,nullptr,nullptr,napi_default,nullptr},
    {"setLoupe",nullptr,SetLoupe,nullptr,nullptr,nullptr,napi_default,nullptr}
  };
  napi_define_properties(env,exports,3,properties);
  return exports;
}
