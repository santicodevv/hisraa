using System.Net;
using System.Text;
using Hisraa.Modules.Modules.Identity.Contracts;

namespace Hisraa.Modules.Modules.Identity.Infrastructure;

/// <summary>A rendered transactional email: subject, branded HTML and a plain-text fallback.</summary>
internal sealed record RenderedEmail(string Subject, string Html, string Text);

/// <summary>Branded Hisraa transactional emails, shared by every delivery provider.</summary>
internal static class HisraaEmails
{
    private const string Blue = "#2563EB";
    private const string BlueDark = "#1D4ED8";
    private const string Sky = "#38BDF8";
    private const string Ink = "#172440";
    private const string Body = "#53627A";
    private const string Muted = "#68768B";
    private const string Line = "#E5EAF1";
    private const string Canvas = "#EDF1F6";
    private const string Soft = "#F7F9FC";
    private const string Font = "Arial,Helvetica,sans-serif";

    /// <summary>Picks the invitation copy from the acceptance route (staff vs. school administrator).</summary>
    public static RenderedEmail Invitation(string acceptanceUrl, InvitationOptions options) =>
        acceptanceUrl.Contains("/accept-staff-invitation", StringComparison.OrdinalIgnoreCase)
            ? StaffInvitation(acceptanceUrl, options)
            : AdministratorInvitation(acceptanceUrl, options);

    public static RenderedEmail AdministratorInvitation(string url, InvitationOptions options) => Render(options, new(
        Subject: "Active su acceso a Hisraa",
        Preheader: "Ha recibido una invitación para administrar su colegio en Hisraa.",
        Label: "Invitación de acceso",
        HeroLines: ["Todo listo.", "Su colegio", "le espera."],
        HeroText: "Un nuevo comienzo para la gestión de su comunidad educativa.",
        Heading: "Le damos la bienvenida a Hisraa.",
        Intro: "Ha recibido una invitación para <strong style=\"color:#253754\">administrar su colegio</strong>. Active su acceso para comenzar a trabajar con su institución.",
        IntroText: "Ha recibido una invitación para administrar su colegio. Active su acceso para comenzar a trabajar con su institución.",
        Cta: "Activar mi acceso",
        Url: url,
        Validity: "Válido durante 48 horas · Un solo uso",
        InfoTitle: "Su acceso comienza con usted.",
        InfoText: "Al abrir el enlace podrá establecer su contraseña. Si ya tiene una cuenta, confirme su contraseña actual.",
        FooterTitle: "¿No esperaba esta invitación?",
        FooterText: "Puede ignorar este mensaje. No comparta el enlace: es personal y permite activar su acceso a la institución."));

    public static RenderedEmail StaffInvitation(string url, InvitationOptions options) => Render(options, new(
        Subject: "Su colegio le invita a Hisraa",
        Preheader: "Su colegio le ha invitado a unirse a su equipo en Hisraa.",
        Label: "Invitación al equipo",
        HeroLines: ["Bienvenido", "al equipo."],
        HeroText: "Su colegio ya trabaja con Hisraa y le espera para comenzar.",
        Heading: "Tiene una invitación de su colegio.",
        Intro: "La dirección de su institución le ha invitado a <strong style=\"color:#253754\">unirse a su equipo en Hisraa</strong>, con los permisos que le fueron asignados.",
        IntroText: "La dirección de su institución le ha invitado a unirse a su equipo en Hisraa, con los permisos que le fueron asignados.",
        Cta: "Aceptar invitación",
        Url: url,
        Validity: "Válido durante 48 horas · Un solo uso",
        InfoTitle: "Su cuenta, sus permisos.",
        InfoText: "Al abrir el enlace podrá crear su contraseña. Si ya usa Hisraa en otro colegio, confirme su contraseña actual.",
        FooterTitle: "¿No esperaba esta invitación?",
        FooterText: "Puede ignorar este mensaje. No comparta el enlace: es personal y da acceso a la institución."));

    public static RenderedEmail PasswordReset(string url, InvitationOptions options) => Render(options, new(
        Subject: "Restablezca su contraseña de Hisraa",
        Preheader: "Use este enlace para crear una nueva contraseña. Vence en 30 minutos.",
        Label: "Seguridad de la cuenta",
        HeroLines: ["Una nueva", "contraseña,", "en un minuto."],
        HeroText: "Recibimos una solicitud para restablecer el acceso a su cuenta.",
        Heading: "Restablezca su contraseña.",
        Intro: "Abra el enlace para <strong style=\"color:#253754\">establecer una nueva contraseña</strong>. Por su seguridad, cerraremos las sesiones abiertas de su cuenta.",
        IntroText: "Abra el enlace para establecer una nueva contraseña. Por su seguridad, cerraremos las sesiones abiertas de su cuenta.",
        Cta: "Crear nueva contraseña",
        Url: url,
        Validity: "Vence en 30 minutos · Un solo uso",
        InfoTitle: "Hisraa nunca le pedirá su contraseña.",
        InfoText: "Ni por correo, ni por teléfono, ni por mensaje. Escríbala solo en la página de su colegio.",
        FooterTitle: "¿No solicitó este cambio?",
        FooterText: "Ignore este correo: su contraseña actual sigue funcionando. Si recibe solicitudes que no hizo, avise a la dirección de su colegio."));

    private sealed record Content(
        string Subject, string Preheader, string Label, string[] HeroLines, string HeroText,
        string Heading, string Intro, string IntroText, string Cta, string Url, string Validity,
        string InfoTitle, string InfoText, string FooterTitle, string FooterText);

    private static string LogoUrl(InvitationOptions options) =>
        !string.IsNullOrWhiteSpace(options.EmailLogoUrl)
            ? options.EmailLogoUrl
            : $"{options.Scheme}://{options.BaseDomain}/brand/hisraa-email-logo.png";

    private static string E(string value) => WebUtility.HtmlEncode(value);

    private static RenderedEmail Render(InvitationOptions options, Content c)
    {
        var url = E(c.Url);
        var hero = string.Join("<br>", c.HeroLines.Select(E));
        var html = $$"""
<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>{{E(c.Subject)}}</title>
<style>
@media (max-width:620px){
  .wrap{padding:16px 10px !important}
  .px{padding-left:26px !important;padding-right:26px !important}
  .hero-title{font-size:38px !important;line-height:42px !important}
}
a.cta:hover{background:{{BlueDark}} !important}
</style>
</head>
<body style="margin:0;padding:0;background:{{Canvas}};-webkit-text-size-adjust:100%">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">{{E(c.Preheader)}}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:{{Canvas}}">
<tr><td class="wrap" align="center" style="padding:36px 16px">
  <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background:#ffffff;border-radius:12px;overflow:hidden">
    <tr><td class="px" style="padding:30px 40px">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
        <td><img src="{{E(LogoUrl(options))}}" width="132" height="27" alt="Hisraa" style="display:block;border:0;width:132px;height:auto"></td>
        <td align="right" style="font-family:{{Font}};font-size:12px;color:{{Muted}}">{{E(c.Label)}}</td>
      </tr></table>
    </td></tr>
    <tr><td class="px" style="background:{{Blue}};padding:44px 40px 40px">
      <h1 class="hero-title" style="margin:0;font-family:{{Font}};font-size:46px;line-height:50px;letter-spacing:-1.4px;font-weight:700;color:#ffffff">{{hero}}</h1>
      <p style="margin:22px 0 0;max-width:320px;font-family:{{Font}};font-size:15px;line-height:23px;color:#ffffff">{{E(c.HeroText)}}</p>
    </td></tr>
    <tr><td style="padding:0;line-height:0;font-size:0"><div style="width:88px;height:7px;background:{{Sky}}"></div></td></tr>
    <tr><td class="px" style="padding:36px 40px 0">
      <h2 style="margin:0 0 14px;font-family:{{Font}};font-size:23px;line-height:30px;letter-spacing:-0.4px;font-weight:700;color:{{Ink}}">{{E(c.Heading)}}</h2>
      <p style="margin:0;font-family:{{Font}};font-size:15px;line-height:26px;color:{{Body}}">{{c.Intro}}</p>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:28px 0 14px"><tr>
        <td align="center" style="border-radius:6px;background:{{Blue}}">
          <a class="cta" href="{{url}}" target="_blank" style="display:block;padding:18px 24px;border-radius:6px;background:{{Blue}};font-family:{{Font}};font-size:16px;font-weight:700;color:#ffffff;text-decoration:none">{{E(c.Cta)}}</a>
        </td>
      </tr></table>
      <p style="margin:0;text-align:center;font-family:{{Font}};font-size:12px;color:{{Muted}}">&#9719;&nbsp; {{E(c.Validity)}}</p>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:30px;border-top:1px solid {{Line}};border-bottom:1px solid {{Line}}"><tr>
        <td width="44" valign="middle" style="padding:22px 18px 22px 0">
          <div style="width:44px;height:44px;border-radius:22px;background:#EEF4FF;text-align:center;line-height:44px;font-family:{{Font}};font-size:20px;color:{{Blue}}">&#128274;</div>
        </td>
        <td valign="middle" style="padding:22px 0;font-family:{{Font}};font-size:13px;line-height:21px;color:{{Body}}">
          <strong style="display:block;color:#253754">{{E(c.InfoTitle)}}</strong>{{E(c.InfoText)}}
        </td>
      </tr></table>
      <p style="margin:22px 0 6px;font-family:{{Font}};font-size:12px;line-height:20px;color:{{Body}}">¿El botón no funciona? Copie y pegue este enlace en su navegador:</p>
      <p style="margin:0 0 28px;font-family:{{Font}};font-size:12px;line-height:20px;word-break:break-all"><a href="{{url}}" target="_blank" style="color:{{Blue}};text-decoration:underline">{{url}}</a></p>
    </td></tr>
    <tr><td class="px" style="background:{{Soft}};padding:24px 40px">
      <p style="margin:0;font-family:{{Font}};font-size:11px;line-height:20px;color:{{Muted}}"><strong style="color:#41516A">{{E(c.FooterTitle)}}</strong><br>{{E(c.FooterText)}}</p>
    </td></tr>
  </table>
  <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px"><tr>
    <td align="center" style="padding:22px 20px 8px;font-family:{{Font}};font-size:11px;line-height:19px;color:{{Muted}}">
      <strong style="display:block;font-size:13px;color:#394B67">Hisraa</strong>Más cerca de su comunidad educativa.<br>Gestión educativa · República Dominicana
    </td>
  </tr></table>
</td></tr>
</table>
</body>
</html>
""";

        var text = new StringBuilder()
            .AppendLine(c.Heading).AppendLine()
            .AppendLine(c.IntroText).AppendLine()
            .AppendLine(c.Cta + ": " + c.Url)
            .AppendLine(c.Validity).AppendLine()
            .AppendLine(c.InfoTitle + " " + c.InfoText).AppendLine()
            .AppendLine(c.FooterTitle + " " + c.FooterText).AppendLine()
            .AppendLine("Hisraa · Más cerca de su comunidad educativa.")
            .ToString();
        return new RenderedEmail(c.Subject, html, text);
    }
}
