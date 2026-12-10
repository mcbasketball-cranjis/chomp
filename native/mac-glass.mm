// Native macOS Liquid Glass. No private selectors or simulated CSS blur.
#import <AppKit/AppKit.h>
#import <QuartzCore/QuartzCore.h>
#import <node_api.h>
#import <objc/runtime.h>
#include <cstring>
#include <cmath>

static char GlassKey,LoupeKey,PanelsKey,BackdropKey,ArtworkKey;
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
  @try { @autoreleasepool {
    if (@available(macOS 26.0, *)) {
      NSView *handle=(__bridge NSView *)pointer;
      NSWindow *window=handle.window;
      NSView *container=window.contentView;
      if (!window || !container || !window.isVisible || !handle.superview || NSIsEmptyRect(container.bounds)) return NapiBool(env,false);
      NSView *existing=objc_getAssociatedObject(container,&GlassKey);
      if (NSWorkspace.sharedWorkspace.accessibilityDisplayShouldReduceTransparency) {
        [existing removeFromSuperview]; objc_setAssociatedObject(container,&GlassKey,nil,OBJC_ASSOCIATION_RETAIN_NONATOMIC);
        return NapiBool(env,false);
      }
      if (existing && existing.superview==container) return NapiBool(env,true);
      NSRect bounds=container.bounds;const CGFloat height=48;NSRect frame=NSMakeRect(NSMinX(bounds),container.isFlipped?NSMinY(bounds):NSMaxY(bounds)-height,NSWidth(bounds),height);
      NSGlassEffectView *glass=[[NSClassFromString(@"NSGlassEffectView") alloc] initWithFrame:frame];
      glass.cornerRadius=0;
      glass.contentView=[[NSView alloc] initWithFrame:glass.bounds];glass.contentView.autoresizingMask=NSViewWidthSizable|NSViewHeightSizable;
      glass.autoresizingMask=NSViewWidthSizable|(container.isFlipped?NSViewMaxYMargin:NSViewMinYMargin);
      // Insert below Chromium's web contents; pointer events stay in Chromium.
      [container addSubview:glass positioned:NSWindowBelow relativeTo:nil];
      objc_setAssociatedObject(container,&GlassKey,glass,OBJC_ASSOCIATION_RETAIN_NONATOMIC);
      window.opaque=NO; window.backgroundColor=NSColor.clearColor;
      return NapiBool(env,true);
    }
  }} @catch(NSException *exception) {
    NSLog(@"Chomp native glass exception: %@",exception.name);
    return NapiBool(env,false);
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

// Native material substrate. The web renderer reveals it through cutouts in
// the canvas background. A local artwork mirror sits behind the glass.
static bool ReadNumber(napi_env env,napi_value object,const char *name,double &v){
  napi_value a;return napi_get_named_property(env,object,name,&a)==napi_ok&&napi_get_value_double(env,a,&v)==napi_ok&&std::isfinite(v);
}
static bool ReadRect(napi_env env,napi_value object,NSRect &r){
  double x,y,w,h;if(!ReadNumber(env,object,"x",x)||!ReadNumber(env,object,"y",y)||!ReadNumber(env,object,"width",w)||!ReadNumber(env,object,"height",h)||w<=0||h<=0||w>65536||h>65536||std::abs(x)>65536||std::abs(y)>65536)return false;r=NSMakeRect(x,y,w,h);return true;
}
static NSRect ConvertWebRect(NSView *handle,NSView *container,NSRect r){
  if(!handle.isFlipped)r.origin.y=NSHeight(handle.bounds)-NSMaxY(r);
  return [handle convertRect:r toView:container];
}
static napi_value SetPanels(napi_env env,napi_callback_info info){
  if(!Supported()||![NSThread isMainThread])return NapiBool(env,false);
  size_t argc=4;napi_value argv[4];napi_get_cb_info(env,info,&argc,argv,nullptr,nullptr);
  if(argc<1)return NapiBool(env,false);bool isBuffer=false;void *data=nullptr;size_t len=0;
  if(napi_is_buffer(env,argv[0],&isBuffer)!=napi_ok||!isBuffer||napi_get_buffer_info(env,argv[0],&data,&len)!=napi_ok||len!=sizeof(void *))return NapiBool(env,false);
  void *pointer=nullptr;std::memcpy(&pointer,data,sizeof(pointer));if(!pointer)return NapiBool(env,false);
  @autoreleasepool{if(@available(macOS 26.0,*)){
    NSView *handle=(__bridge NSView *)pointer,*container=handle.window.contentView;if(!container)return NapiBool(env,false);
    ChompLoupeHost *host=objc_getAssociatedObject(container,&PanelsKey);
    if(argc==1||NSWorkspace.sharedWorkspace.accessibilityDisplayShouldReduceTransparency){[host removeFromSuperview];objc_setAssociatedObject(container,&PanelsKey,nil,OBJC_ASSOCIATION_RETAIN_NONATOMIC);return NapiBool(env,false);}
    bool isArray=false;uint32_t count=0;if(argc!=4||napi_is_array(env,argv[1],&isArray)!=napi_ok||!isArray||napi_get_array_length(env,argv[1],&count)!=napi_ok||count>8)return NapiBool(env,false);
    napi_value boardValue,artValue,darkValue;NSRect board,art;bool dark=false;
    if(napi_get_named_property(env,argv[2],"board",&boardValue)!=napi_ok||napi_get_named_property(env,argv[2],"artwork",&artValue)!=napi_ok||!ReadRect(env,boardValue,board)||!ReadRect(env,artValue,art)||napi_get_named_property(env,argv[2],"dark",&darkValue)!=napi_ok||napi_get_value_bool(env,darkValue,&dark)!=napi_ok)return NapiBool(env,false);
    NSMutableArray<NSValue *> *frames=[NSMutableArray array];NSMutableArray<NSNumber *> *radii=[NSMutableArray array];
    for(uint32_t i=0;i<count;i++){napi_value item;NSRect r;double radius;if(napi_get_element(env,argv[1],i,&item)!=napi_ok||!ReadRect(env,item,r)||!ReadNumber(env,item,"radius",radius)||radius<0||radius>40)return NapiBool(env,false);[frames addObject:[NSValue valueWithRect:ConvertWebRect(handle,container,r)]];[radii addObject:@(radius)];}
    bool pngBuffer=false;napi_is_buffer(env,argv[3],&pngBuffer);NSImage *image=nil;if(pngBuffer){void *png=nullptr;size_t bytes=0;if(napi_get_buffer_info(env,argv[3],&png,&bytes)!=napi_ok||bytes>8*1024*1024)return NapiBool(env,false);image=[[NSImage alloc] initWithData:[NSData dataWithBytes:png length:bytes]];if(!image)return NapiBool(env,false);}
    if(!host){host=[[ChompLoupeHost alloc] initWithFrame:container.bounds];host.autoresizingMask=NSViewWidthSizable|NSViewHeightSizable;NSView *titleGlass=objc_getAssociatedObject(container,&GlassKey);[container addSubview:host positioned:NSWindowBelow relativeTo:titleGlass];objc_setAssociatedObject(container,&PanelsKey,host,OBJC_ASSOCIATION_RETAIN_NONATOMIC);}
    host.frame=container.bounds;host.wantsLayer=YES;host.layer.backgroundColor=(dark?[NSColor colorWithWhite:.15 alpha:1]:[NSColor colorWithWhite:.95 alpha:1]).CGColor;
    NSView *backdrop=objc_getAssociatedObject(host,&BackdropKey);NSImageView *artwork=objc_getAssociatedObject(host,&ArtworkKey);
    if(!backdrop){backdrop=[[NSView alloc] initWithFrame:NSZeroRect];backdrop.wantsLayer=YES;backdrop.layer.masksToBounds=YES;artwork=[[NSImageView alloc] initWithFrame:NSZeroRect];artwork.imageScaling=NSImageScaleAxesIndependently;[backdrop addSubview:artwork];[host addSubview:backdrop positioned:NSWindowBelow relativeTo:nil];objc_setAssociatedObject(host,&BackdropKey,backdrop,OBJC_ASSOCIATION_RETAIN_NONATOMIC);objc_setAssociatedObject(host,&ArtworkKey,artwork,OBJC_ASSOCIATION_RETAIN_NONATOMIC);}
    backdrop.frame=[host convertRect:ConvertWebRect(handle,container,board) fromView:container];
    backdrop.layer.backgroundColor=(dark?[NSColor colorWithWhite:.15 alpha:1]:[NSColor colorWithWhite:.84 alpha:1]).CGColor;
    artwork.frame=[backdrop convertRect:ConvertWebRect(handle,container,art) fromView:container];if(image)artwork.image=image;
    NSMutableArray<NSGlassEffectView *> *glasses=[NSMutableArray array];for(NSView *view in host.subviews)if([view isKindOfClass:NSClassFromString(@"NSGlassEffectView")])[glasses addObject:(NSGlassEffectView *)view];
    while(glasses.count>count){[glasses.lastObject removeFromSuperview];[glasses removeLastObject];}
    while(glasses.count<count){NSGlassEffectView *glass=[[NSClassFromString(@"NSGlassEffectView") alloc] initWithFrame:NSZeroRect];glass.contentView=[[NSView alloc] initWithFrame:NSZeroRect];[host addSubview:glass positioned:NSWindowAbove relativeTo:nil];[glasses addObject:glass];}
    for(uint32_t i=0;i<count;i++){NSGlassEffectView *glass=glasses[i];glass.frame=[host convertRect:frames[i].rectValue fromView:container];glass.cornerRadius=radii[i].doubleValue;glass.contentView.frame=glass.bounds;}
    return NapiBool(env,true);
  }}return NapiBool(env,false);
}

NAPI_MODULE_INIT() {
  napi_property_descriptor properties[]={
    {"isSupported",nullptr,IsSupported,nullptr,nullptr,nullptr,napi_default,nullptr},
    {"apply",nullptr,Apply,nullptr,nullptr,nullptr,napi_default,nullptr},
    {"setLoupe",nullptr,SetLoupe,nullptr,nullptr,nullptr,napi_default,nullptr},
    {"setPanels",nullptr,SetPanels,nullptr,nullptr,nullptr,napi_default,nullptr}
  };
  napi_define_properties(env,exports,4,properties);
  return exports;
}
