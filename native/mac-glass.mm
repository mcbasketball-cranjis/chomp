// Native macOS Liquid Glass. No private selectors or simulated CSS blur.
#import <AppKit/AppKit.h>
#import <node_api.h>
#import <objc/runtime.h>
#include <cstring>

static char GlassKey;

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
NAPI_MODULE_INIT() {
  napi_property_descriptor properties[]={
    {"isSupported",nullptr,IsSupported,nullptr,nullptr,nullptr,napi_default,nullptr},
    {"apply",nullptr,Apply,nullptr,nullptr,nullptr,napi_default,nullptr}
  };
  napi_define_properties(env,exports,2,properties);
  return exports;
}
