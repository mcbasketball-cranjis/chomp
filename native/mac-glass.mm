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

static napi_value Boolean(napi_env env, bool value) {
  napi_value result; napi_get_boolean(env, value, &result); return result;
}
static bool Supported() {
  if (@available(macOS 26.0, *)) return NSClassFromString(@"NSGlassEffectView") != Nil;
  return false;
}
static napi_value IsSupported(napi_env env, napi_callback_info info) {
  return Boolean(env, Supported());
}
static napi_value Apply(napi_env env, napi_callback_info info) {
  if (!Supported() || ![NSThread isMainThread]) return Boolean(env, false);
  size_t argc=1; napi_value arg; napi_get_cb_info(env,info,&argc,&arg,nullptr,nullptr);
  bool buffer=false; void *data=nullptr; size_t length=0;
  if (argc!=1 || napi_is_buffer(env,arg,&buffer)!=napi_ok || !buffer ||
      napi_get_buffer_info(env,arg,&data,&length)!=napi_ok || length!=sizeof(void *)) {
    napi_throw_type_error(env,nullptr,"Expected Electron NSView handle"); return nullptr;
  }
  void *pointer=nullptr; std::memcpy(&pointer,data,sizeof(pointer));
  if (!pointer) return Boolean(env,false);
  @autoreleasepool {
    if (@available(macOS 26.0, *)) {
      NSView *handle=(__bridge NSView *)pointer;
      NSWindow *window=handle.window;
      NSView *container=window.contentView;
      if (!window || !container) return Boolean(env,false);
      NSView *existing=objc_getAssociatedObject(container,&GlassKey);
      if (NSWorkspace.sharedWorkspace.accessibilityDisplayShouldReduceTransparency) {
        [existing removeFromSuperview]; objc_setAssociatedObject(container,&GlassKey,nil,OBJC_ASSOCIATION_RETAIN_NONATOMIC);
        return Boolean(env,false);
      }
      if (existing && existing.superview==container) return Boolean(env,true);
      NSGlassEffectView *glass=[[NSClassFromString(@"NSGlassEffectView") alloc] initWithFrame:container.bounds];
      glass.cornerRadius=0;
      glass.autoresizingMask=NSViewWidthSizable|NSViewHeightSizable;
      // Insert below Chromium's web contents; pointer events stay in Chromium.
      [container addSubview:glass positioned:NSWindowBelow relativeTo:nil];
      objc_setAssociatedObject(container,&GlassKey,glass,OBJC_ASSOCIATION_RETAIN_NONATOMIC);
      window.opaque=NO; window.backgroundColor=NSColor.clearColor;
      return Boolean(env,true);
    }
  }
  return Boolean(env,false);
}
// A native glass-backed overlay above the web contents. Exact pixel grid and
// swatches are provided as a raster by the renderer, not refracted glass.
static napi_value SetLoupe(napi_env env,napi_callback_info info){
  if(!Supported()||![NSThread isMainThread])return Boolean(env,false);
  size_t argc=5;napi_value argv[5];napi_get_cb_info(env,info,&argc,argv,nullptr,nullptr);
  if(argc<1)return Boolean(env,false);
  void *data=nullptr;size_t len=0;bool isBuffer=false;
  if(napi_is_buffer(env,argv[0],&isBuffer)!=napi_ok||!isBuffer||napi_get_buffer_info(env,argv[0],&data,&len)!=napi_ok||len!=sizeof(void *))return Boolean(env,false);
  void *pointer=nullptr;std::memcpy(&pointer,data,sizeof(pointer));if(!pointer)return Boolean(env,false);
  @autoreleasepool{
    if(@available(macOS 26.0,*)){
      NSView *handle=(__bridge NSView *)pointer;NSView *container=handle.window.contentView;if(!container)return Boolean(env,false);
      ChompLoupeHost *host=objc_getAssociatedObject(container,&LoupeKey);
      if(argc==1||NSWorkspace.sharedWorkspace.accessibilityDisplayShouldReduceTransparency){[host removeFromSuperview];objc_setAssociatedObject(container,&LoupeKey,nil,OBJC_ASSOCIATION_RETAIN_NONATOMIC);return Boolean(env,false);}
      double x=0,y=0,size=0;void *png=nullptr;size_t pngSize=0;
      if(argc!=5||napi_get_value_double(env,argv[1],&x)!=napi_ok||napi_get_value_double(env,argv[2],&y)!=napi_ok||napi_get_value_double(env,argv[3],&size)!=napi_ok||napi_get_buffer_info(env,argv[4],&png,&pngSize)!=napi_ok||pngSize>512*1024||size!=188||!std::isfinite(x)||!std::isfinite(y))return Boolean(env,false);
      NSImage *image=[[NSImage alloc] initWithData:[NSData dataWithBytes:png length:pngSize]];if(!image)return Boolean(env,false);
      NSRect webRect=[handle convertRect:NSMakeRect(x,handle.isFlipped?y:handle.bounds.size.height-y-size,size,size) toView:container];
      if(!host){
        host=[[ChompLoupeHost alloc] initWithFrame:webRect];
        NSGlassEffectView *glass=[[NSClassFromString(@"NSGlassEffectView") alloc] initWithFrame:host.bounds];
        glass.cornerRadius=28;glass.autoresizingMask=NSViewWidthSizable|NSViewHeightSizable;
        NSImageView *content=[[NSImageView alloc] initWithFrame:glass.bounds];content.imageScaling=NSImageScaleAxesIndependently;content.autoresizingMask=NSViewWidthSizable|NSViewHeightSizable;glass.contentView=content;
        [host addSubview:glass];[container addSubview:host positioned:NSWindowAbove relativeTo:nil];
        objc_setAssociatedObject(container,&LoupeKey,host,OBJC_ASSOCIATION_RETAIN_NONATOMIC);
      }
      host.frame=webRect;NSGlassEffectView *glass=(NSGlassEffectView *)host.subviews.firstObject;NSImageView *content=(NSImageView *)glass.contentView;content.image=image;
      return Boolean(env,true);
    }
  }
  return Boolean(env,false);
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
