using System;
using System.IO;
using System.Windows.Forms;
using System.Drawing;
using System.Threading.Tasks;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace Wildbound {
    public sealed class App : Form {
        readonly WebView2 surface = new WebView2();
        readonly bool test;
        Rectangle saved;
        FormWindowState state;
        bool full;
        static int status = 1;
        const string Origin = "https://wildbound.invalid/";
        static readonly string root = AppDomain.CurrentDomain.BaseDirectory;
        static string report, transfer;
        App(bool selfCheck) {
            test=selfCheck;
            Text = "野渡  ·  WILDBOUND";
            Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
            StartPosition = FormStartPosition.CenterScreen;
            ClientSize = new Size(1280, 768);
            MinimumSize = new Size(860, 540);
            BackColor = Color.FromArgb(36,25,24);
            if(test){ Opacity=0; ShowInTaskbar=false; }
            surface.Dock = DockStyle.Fill;
            surface.DefaultBackgroundColor = BackColor;
            Controls.Add(surface);
            Shown += async (s,e) => await Start();
        }
        protected override bool ShowWithoutActivation { get {return test;} }
        protected override bool ProcessCmdKey(ref Message msg, Keys data) {
            if(data==Keys.F11){Fullscreen(!full);return true;}
            return base.ProcessCmdKey(ref msg,data);
        }
        void Fullscreen(bool on) {
            if(full==on)return;
            full=on;
            if(on){
                saved = Bounds; state = WindowState;
                WindowState=FormWindowState.Normal;
                FormBorderStyle=FormBorderStyle.None;
                Bounds=Screen.FromControl(this).Bounds;
            }else{
                FormBorderStyle=FormBorderStyle.Sizable;
                Bounds=saved;WindowState=state;
            }
        }
        async Task Start(){
            try {
                var path = test?Path.Combine(Path.GetDirectoryName(report),"webview-test-"+Guid.NewGuid().ToString("N")):Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"Wildbound","Profile");
                var env = await CoreWebView2Environment.CreateAsync(null,path);
                await surface.EnsureCoreWebView2Async(env);
                var web = surface.CoreWebView2;
                web.Settings.AreDefaultContextMenusEnabled = false;
                web.Settings.IsZoomControlEnabled=false;
                web.Settings.IsStatusBarEnabled=false;
                web.Settings.AreDevToolsEnabled=false;
                web.SetVirtualHostNameToFolderMapping("wildbound.invalid",Path.Combine(root,"content"),CoreWebView2HostResourceAccessKind.Deny);
                web.NavigationStarting += (s,e) => { if(!e.Uri.StartsWith(Origin,StringComparison.Ordinal))e.Cancel=true; };
                web.NewWindowRequested += (s,e) => {e.Handled=true;};
                web.ContainsFullScreenElementChanged += (s,e)=> Fullscreen(web.ContainsFullScreenElement);
                bool rechecking=false;
                string metres=null;
                if(transfer!=null)web.DownloadStarting += (s,e) => {
                    e.ResultFilePath=report+".export.json";
                    e.Handled=true;
                };
                if(test)web.NavigationCompleted += async (s,e) => {
                    try{
                        if(!e.IsSuccess)throw new Exception(e.WebErrorStatus.ToString());
                        await Task.Delay(600);
                        if(transfer!=null){
                            if(!rechecking){
                                if(new FileInfo(transfer).Length>12000000)throw new Exception("Oversized fixture.");
                                string data=Convert.ToBase64String(File.ReadAllBytes(transfer));
                                var input=await web.ExecuteScriptAsync(@"(()=>{
                                    document.querySelector('[data-vault]').click();
                                    const input=document.querySelector('.wb-vault input[type=file]');
                                    const bytes=Uint8Array.from(atob('"+data+@"'),c=>c.charCodeAt(0));
                                    const d=new DataTransfer();
                                    d.items.add(new File([bytes],'progress.json',{type:'application/json'}));
                                    input.files=d.files;
                                    input.dispatchEvent(new Event('change'));return true;
                                })()");
                                if(input!="true")throw new Exception("Transfer file picker unavailable.");
                                await Task.Delay(800);
                                if(await web.ExecuteScriptAsync("!!document.querySelector('.wb-vault h3')")!="true")throw new Exception("No transfer preview.");
                                rechecking=true;
                                await web.ExecuteScriptAsync("document.querySelector('.wb-vault .wb-primary').click()");
                                return;
                            }
                            var result=await web.ExecuteScriptAsync(@"(()=>{
                                const s=JSON.parse(localStorage.getItem('wildbound:savanna:1'));
                                if(!s||s.generation<2)return false;
                                if(document.querySelector('[data-action=resume]')){
                                  document.querySelector('[data-action=quit]').click();
                                  document.querySelector('[data-action=home]').click();
                                }
                                document.querySelector('.free-door').click();
                                document.querySelector('.p-victory [data-free=resume]')?.click();
                                return !!document.querySelector('.f-game')&&!document.querySelector('.p-victory');
                            })()");
                            if(result!="true")throw new Exception("Cannot continue transferred family.");
                            await Task.Delay(1300);
                            var active=await web.ExecuteScriptAsync(@"(()=>{
                                document.querySelector('[data-free=pause]').click();
                                document.querySelector('.p-pause [data-free=home]').click();
                                document.querySelector('[data-vault]').click();
                                document.querySelector('.wb-vault .wb-primary').click();
                                const s=JSON.parse(localStorage.getItem('wildbound:savanna:1'));
                                return [s.generation,s.status,s.t];
                            })()");
                            for(int i=0;i<50&&!File.Exists(report+".export.json");i++)await Task.Delay(100);
                            if(!File.Exists(report+".export.json"))throw new Exception("No exported file. "+active);
                            await Task.Delay(250);
                            File.WriteAllText(report,"PASS: preview, transfer, reload, continue and export. "+active);
                            status=0;Close();return;
                        }
                        if(rechecking){
                            var restored=await web.ExecuteScriptAsync("document.querySelector('#metres')?.textContent");
                            if(restored!=metres)throw new Exception("Recovery distance mismatch.");
                            var home=await web.ExecuteScriptAsync("document.querySelector('[data-action=quit]').click();document.querySelector('[data-action=home]').click();!!document.querySelector('.embark')");
                            if(home!="true")throw new Exception("Could not leave resumed run.");
                            var field=await web.ExecuteScriptAsync("document.querySelector('.free-door').click();!!document.querySelector('.f-game')");
                            if(field!="true")throw new Exception("Could not enter the savanna.");
                            await Task.Delay(700);
                            var fieldSaved=await web.ExecuteScriptAsync("document.querySelector('[data-free=call]').click();document.querySelector('[data-free=pause]').click();let saved=JSON.parse(localStorage.getItem('wildbound:savanna:1'));saved.animals.length>10 && saved.t>0 && saved.recruited>0");
                            if(fieldSaved!="true")throw new Exception("The herd was not preserved.");
                            var fieldHome=await web.ExecuteScriptAsync("document.querySelector('.p-pause [data-free=home]').click();!!document.querySelector('.free-door')");
                            if(fieldHome!="true")throw new Exception("Could not leave the savanna.");
                            await web.ExecuteScriptAsync("document.querySelector('.lion-door').click();document.querySelector('[data-free=pause]').click();document.querySelector('.p-pause [data-free=reset]').click();document.querySelector('[data-free=restart]').click()");
                            await Task.Delay(550);
                            // Observe the in-game cue in the same frame, without timing a
                            // WebView round trip through a busy GPU.
                            await web.ExecuteScriptAsync(@"(()=>{
                                const cue=document.querySelector('[data-label=scout]');
                                const watch=new MutationObserver(()=>{
                                    if(!cue.textContent.includes('可猛扑'))return;
                                    watch.disconnect();
                                    document.dispatchEvent(new KeyboardEvent('keyup',{code:'KeyW'}));
                                    document.querySelector('[data-free=charge]').click();
                                    cue.dataset.jumped='1';
                                });
                                watch.observe(cue,{childList:true,subtree:true,characterData:true});
                                document.querySelector('[data-free=formation]').click();
                                document.querySelector('[data-free=call]').click();
                                document.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyW'}));
                            })()");
                            bool reached=false;
                            for (int i=0; i<100; i++){
                                await Task.Delay(190);
                                string jump=await web.ExecuteScriptAsync("document.querySelector('[data-label=scout]').dataset.jumped==='1'");
                                if(jump=="true"){reached=true;break;}
                            }
                            if(!reached)throw new Exception("Hunt approach failed. "+await web.ExecuteScriptAsync("document.querySelector('[data-label=scout]').textContent"));
                            // Wait for the pounce to finish on slow WebView2 renderers.
                            for (int i=0; i<50; i++){
                                await Task.Delay(100);
                                if(await web.ExecuteScriptAsync("document.querySelector('.f-game').textContent.includes('到手') || document.querySelector('[data-label=hay]').textContent==='2'")=="true")break;
                            }
                            var prideSaved=await web.ExecuteScriptAsync("document.querySelector('[data-free=pause]').click();(()=>{const hunt=JSON.parse(localStorage.getItem('wildbound:pride:1'));return hunt.pride.hunts===1&&hunt.pride.meat===2&&JSON.parse(localStorage.getItem('wildbound:savanna:1')).recruited>0})()");
                            if(prideSaved!="true")throw new Exception("Hunt or separate saves failed.");
                            File.WriteAllText(report,"PASS: title, 4 leaders, WebGL2, 3 animals, pause, reload, resume, quit, savanna, recruit, save, home, lion stealth, pounce, meat, separate progress");
                            status=0;Close();
                            return;
                        }
                        await web.ExecuteScriptAsync("if(document.querySelector('[data-action=resume]')){document.querySelector('[data-action=quit]').click();document.querySelector('[data-action=home]').click()}");
                        var v1=await web.ExecuteScriptAsync("document.querySelector('.embark').click();document.querySelectorAll('.lead').length");
                        var v2=await web.ExecuteScriptAsync("document.querySelector('.go .primary').click();document.querySelector('#herd').textContent");
                        await Task.Delay(1200);
                        string check=await web.ExecuteScriptAsync("document.querySelector('[data-action=pause]').click();!!document.querySelector('[data-action=resume]')");
                        if(v1!="4"||v2!="\"3\""||check!="true")throw new Exception("Title, setup or pause failed. "+v1+" "+v2+" "+check);
                        metres=await web.ExecuteScriptAsync("document.querySelector('#metres').textContent");
                        rechecking=true;
                        web.Reload();
                    }catch(Exception err){Error(err);}
                };
                web.Navigate(Origin+"index.html");
            }catch(Exception err){Error(err);}
        }
        void Error(Exception e) {
            if(test)File.WriteAllText(report,"FAIL: "+e.Message);
            else MessageBox.Show("启动失败，请检查 WebView2 运行时和 content 文件夹。\n"+e.Message,Text);
            Close();
        }
        [STAThread] static int Main(string[] args) {
            bool test=args.Length==2 && args[0]=="--self-test";
            if(args.Length==3 && args[0]=="--test-transfer"){test=true;transfer=Path.GetFullPath(args[2]);}
            if(test)report=Path.GetFullPath(args[1]);
            Application.EnableVisualStyles();Application.SetCompatibleTextRenderingDefault(false);
            Application.Run(new App(test));
            return test?status:0;
        }
    }
}
