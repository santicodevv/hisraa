using System.Net;
using System.Text;

namespace Hisraa.Modules.Modules.Identity.Infrastructure;

/// <summary>An image sent as an inline attachment and referenced from the HTML as cid:{ContentId}.</summary>
internal sealed record EmailImage(string ContentId, string FileName, byte[] Content);

/// <summary>A rendered transactional email: subject, branded HTML, plain-text fallback and inline images.</summary>
internal sealed record RenderedEmail(string Subject, string Html, string Text, IReadOnlyList<EmailImage> Images);

/// <summary>
/// Branded Hisraa transactional emails, shared by every delivery provider.
/// Images travel inline (cid:) so they render in Gmail/Outlook without a public URL.
/// </summary>
internal static class HisraaEmails
{
    private const string Blue = "#2563EB";
    private const string Sky = "#38BDF8";
    private const string Navy = "#0F172A";
    private const string Ink = "#172440";
    private const string Body = "#4B5A72";
    private const string Muted = "#6B7A90";
    private const string Line = "#E5EAF1";
    private const string Canvas = "#EEF2F7";
    private const string Soft = "#F6F8FB";
    private const string Font = "'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

    private static readonly Lazy<IReadOnlyList<EmailImage>> Images = new(() =>
    [
        Load("hisraa-logo", "logo.png"),
        Load("hisraa-hero", "hero-art.png"),
        Load("hisraa-lock", "lock.png"),
        Load("hisraa-clock", "clock.png"),
    ]);

    /// <summary>Picks the invitation copy from the acceptance route (staff vs. school administrator).</summary>
    public static RenderedEmail Invitation(string acceptanceUrl) =>
        acceptanceUrl.Contains("/accept-staff-invitation", StringComparison.OrdinalIgnoreCase)
            ? StaffInvitation(acceptanceUrl)
            : AdministratorInvitation(acceptanceUrl);

    public static RenderedEmail AdministratorInvitation(string url) => Render(new(
        Subject: "Active su acceso a Hisraa",
        Preheader: "Ha recibido una invitación para administrar su colegio en Hisraa.",
        Label: "Invitación de acceso",
        HeroLines: ["Todo listo.", "Su colegio", "le espera."],
        HeroText: "Un nuevo comienzo para la gestión de su comunidad educativa.",
        Heading: "Le damos la bienvenida a Hisraa.",
        Intro: "Ha recibido una invitación para <strong style=\"color:" + Ink + "\">administrar su colegio</strong>. Active su acceso para comenzar a trabajar con su institución.",
        IntroText: "Ha recibido una invitación para administrar su colegio. Active su acceso para comenzar a trabajar con su institución.",
        Cta: "Activar mi acceso",
        Url: url,
        Validity: "Válido durante 48 horas · Un solo uso",
        Steps: ["Abra el enlace desde este correo.", "Cree su contraseña o confirme la actual.", "Configure su colegio y su equipo."],
        InfoTitle: "Su acceso comienza con usted.",
        InfoText: "El enlace es personal. Si ya tiene una cuenta en Hisraa, confirme su contraseña actual.",
        FooterTitle: "¿No esperaba esta invitación?",
        FooterText: "Puede ignorar este mensaje. No comparta el enlace: permite activar el acceso a la institución."));

    public static RenderedEmail StaffInvitation(string url) => Render(new(
        Subject: "Su colegio le invita a Hisraa",
        Preheader: "Su colegio le ha invitado a unirse a su equipo en Hisraa.",
        Label: "Invitación al equipo",
        HeroLines: ["Bienvenido", "al equipo."],
        HeroText: "Su colegio ya trabaja con Hisraa y le espera para comenzar.",
        Heading: "Tiene una invitación de su colegio.",
        Intro: "La dirección de su institución le ha invitado a <strong style=\"color:" + Ink + "\">unirse a su equipo en Hisraa</strong>, con los permisos que le fueron asignados.",
        IntroText: "La dirección de su institución le ha invitado a unirse a su equipo en Hisraa, con los permisos que le fueron asignados.",
        Cta: "Aceptar invitación",
        Url: url,
        Validity: "Válido durante 48 horas · Un solo uso",
        Steps: ["Acepte la invitación con el botón.", "Cree su contraseña o confirme la actual.", "Entre al portal de su colegio."],
        InfoTitle: "Su cuenta, sus permisos.",
        InfoText: "Si ya usa Hisraa en otro colegio, confirme su contraseña actual: verá cada institución por separado.",
        FooterTitle: "¿No esperaba esta invitación?",
        FooterText: "Puede ignorar este mensaje. No comparta el enlace: es personal y da acceso a la institución."));

    public static RenderedEmail PasswordReset(string url) => Render(new(
        Subject: "Restablezca su contraseña de Hisraa",
        Preheader: "Use este enlace para crear una nueva contraseña. Vence en 30 minutos.",
        Label: "Seguridad de la cuenta",
        HeroLines: ["Una nueva", "contraseña,", "en un minuto."],
        HeroText: "Recibimos una solicitud para restablecer el acceso a su cuenta.",
        Heading: "Restablezca su contraseña.",
        Intro: "Abra el enlace para <strong style=\"color:" + Ink + "\">establecer una nueva contraseña</strong>. Por su seguridad, cerraremos las sesiones abiertas de su cuenta.",
        IntroText: "Abra el enlace para establecer una nueva contraseña. Por su seguridad, cerraremos las sesiones abiertas de su cuenta.",
        Cta: "Crear nueva contraseña",
        Url: url,
        Validity: "Vence en 30 minutos · Un solo uso",
        Steps: ["Abra el enlace desde este correo.", "Escriba su nueva contraseña.", "Inicie sesión de nuevo en su colegio."],
        InfoTitle: "Hisraa nunca le pedirá su contraseña.",
        InfoText: "Ni por correo, ni por teléfono, ni por mensaje. Escríbala solo en la página de su colegio.",
        FooterTitle: "¿No solicitó este cambio?",
        FooterText: "Ignore este correo: su contraseña actual sigue funcionando. Si recibe solicitudes que no hizo, avise a la dirección de su colegio."));

    private sealed record Content(
        string Subject, string Preheader, string Label, string[] HeroLines, string HeroText,
        string Heading, string Intro, string IntroText, string Cta, string Url, string Validity,
        string[] Steps, string InfoTitle, string InfoText, string FooterTitle, string FooterText);

    private static EmailImage Load(string contentId, string fileName)
    {
        var assembly = typeof(HisraaEmails).Assembly;
        using var stream = assembly.GetManifestResourceStream("HisraaEmail." + fileName)
            ?? throw new InvalidOperationException($"Falta el recurso de correo {fileName}.");
        using var buffer = new MemoryStream();
        stream.CopyTo(buffer);
        return new EmailImage(contentId, fileName, buffer.ToArray());
    }

    private static string E(string value) => WebUtility.HtmlEncode(value);

    private static string Steps(string[] steps)
    {
        var rows = new StringBuilder();
        for (var i = 0; i < steps.Length; i++)
        {
            rows.Append("<tr><td width=\"34\" valign=\"top\" style=\"padding:0 0 12px\">")
                .Append("<div style=\"width:24px;height:24px;border-radius:12px;background:#EEF4FF;color:").Append(Blue)
                .Append(";font-family:").Append(Font).Append(";font-size:12px;font-weight:700;line-height:24px;text-align:center\">")
                .Append(i + 1).Append("</div></td>")
                .Append("<td valign=\"top\" style=\"padding:3px 0 12px;font-family:").Append(Font)
                .Append(";font-size:14px;line-height:20px;color:").Append(Body).Append("\">").Append(E(steps[i])).Append("</td></tr>");
        }
        return rows.ToString();
    }

    private static RenderedEmail Render(Content c)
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
  .wrap{padding:12px 8px !important}
  .px{padding-left:24px !important;padding-right:24px !important}
  .hero-text{padding:36px 24px 32px !important}
  .hero-title{font-size:36px !important;line-height:40px !important}
  .hero-art{display:none !important;width:0 !important}
}
</style>
</head>
<body style="margin:0;padding:0;background:{{Canvas}};-webkit-text-size-adjust:100%">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">{{E(c.Preheader)}}&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:{{Canvas}}">
<tr><td class="wrap" align="center" style="padding:40px 16px">
  <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid {{Line}}">
    <tr><td class="px" style="padding:28px 40px">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
        <td valign="middle"><img src="cid:hisraa-logo" width="118" height="24" alt="Hisraa" style="display:block;border:0;outline:none;width:118px;height:24px"></td>
        <td align="right" valign="middle"><span style="display:inline-block;padding:6px 12px;border-radius:999px;background:{{Soft}};border:1px solid {{Line}};font-family:{{Font}};font-size:12px;font-weight:600;color:{{Muted}}">{{E(c.Label)}}</span></td>
      </tr></table>
    </td></tr>
    <tr><td style="padding:0;background:{{Blue}}">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:{{Blue}}"><tr>
        <td class="hero-text" valign="top" style="padding:46px 0 42px 40px">
          <h1 class="hero-title" style="margin:0;font-family:{{Font}};font-size:44px;line-height:48px;letter-spacing:-1.4px;font-weight:700;color:#ffffff">{{hero}}</h1>
          <p style="margin:20px 0 0;font-family:{{Font}};font-size:15px;line-height:23px;color:#DBE7FF">{{E(c.HeroText)}}</p>
        </td>
        <td class="hero-art" width="220" valign="bottom" style="width:220px;padding:0;line-height:0;font-size:0"><img src="cid:hisraa-hero" width="220" height="300" alt="" style="display:block;border:0;width:220px;height:300px"></td>
      </tr></table>
    </td></tr>
    <tr><td style="padding:0;line-height:0;font-size:0;background:#ffffff"><div style="width:88px;height:6px;background:{{Sky}}"></div></td></tr>
    <tr><td class="px" style="padding:38px 40px 0">
      <h2 style="margin:0 0 12px;font-family:{{Font}};font-size:22px;line-height:30px;letter-spacing:-0.4px;font-weight:700;color:{{Ink}}">{{E(c.Heading)}}</h2>
      <p style="margin:0;font-family:{{Font}};font-size:15px;line-height:25px;color:{{Body}}">{{c.Intro}}</p>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:28px 0 12px"><tr>
        <td align="center" style="border-radius:10px;background:{{Navy}}">
          <a href="{{url}}" target="_blank" style="display:block;padding:17px 24px;border-radius:10px;background:{{Navy}};font-family:{{Font}};font-size:16px;font-weight:700;color:#ffffff;text-decoration:none">{{E(c.Cta)}}&nbsp;&nbsp;&rarr;</a>
        </td>
      </tr></table>
      <table role="presentation" align="center" cellpadding="0" cellspacing="0" border="0"><tr>
        <td valign="middle" style="padding-right:6px;line-height:0"><img src="cid:hisraa-clock" width="14" height="14" alt="" style="display:block;border:0;width:14px;height:14px"></td>
        <td valign="middle" style="font-family:{{Font}};font-size:12px;color:{{Muted}}">{{E(c.Validity)}}</td>
      </tr></table>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:32px;border-top:1px solid {{Line}}"><tr><td style="padding-top:26px">
        <p style="margin:0 0 14px;font-family:{{Font}};font-size:12px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase;color:{{Muted}}">Cómo empezar</p>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">{{Steps(c.Steps)}}</table>
      </td></tr></table>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:14px;background:{{Soft}};border-radius:12px"><tr>
        <td width="48" valign="middle" style="padding:18px 14px 18px 18px;line-height:0"><img src="cid:hisraa-lock" width="44" height="44" alt="" style="display:block;border:0;width:44px;height:44px"></td>
        <td valign="middle" style="padding:18px 18px 18px 0;font-family:{{Font}};font-size:13px;line-height:20px;color:{{Body}}">
          <strong style="display:block;margin-bottom:2px;color:{{Ink}}">{{E(c.InfoTitle)}}</strong>{{E(c.InfoText)}}
        </td>
      </tr></table>
      <p style="margin:24px 0 6px;font-family:{{Font}};font-size:12px;line-height:18px;color:{{Muted}}">¿El botón no funciona? Copie y pegue este enlace en su navegador:</p>
      <p style="margin:0 0 32px;padding:10px 12px;border:1px dashed {{Line}};border-radius:8px;font-family:Consolas,Menlo,monospace;font-size:11px;line-height:17px;word-break:break-all"><a href="{{url}}" target="_blank" style="color:{{Blue}};text-decoration:none">{{url}}</a></p>
    </td></tr>
    <tr><td class="px" style="background:{{Soft}};border-top:1px solid {{Line}};padding:22px 40px">
      <p style="margin:0;font-family:{{Font}};font-size:12px;line-height:19px;color:{{Muted}}"><strong style="color:#41516A">{{E(c.FooterTitle)}}</strong><br>{{E(c.FooterText)}}</p>
    </td></tr>
  </table>
  <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px"><tr>
    <td align="center" style="padding:26px 20px 6px;font-family:{{Font}};font-size:12px;line-height:19px;color:{{Muted}}">
      <strong style="color:{{Ink}}">Hisraa</strong> &middot; Más cerca de su comunidad educativa.<br>
      <span style="font-size:11px">Gestión educativa para colegios de República Dominicana. Este es un mensaje automático; no responda a este correo.</span>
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
            .AppendLine("Cómo empezar:");
        for (var i = 0; i < c.Steps.Length; i++) text.AppendLine((i + 1).ToString(System.Globalization.CultureInfo.InvariantCulture) + ". " + c.Steps[i]);
        text.AppendLine()
            .AppendLine(c.InfoTitle + " " + c.InfoText).AppendLine()
            .AppendLine(c.FooterTitle + " " + c.FooterText).AppendLine()
            .AppendLine("Hisraa · Más cerca de su comunidad educativa.");
        return new RenderedEmail(c.Subject, html, text.ToString(), Images.Value);
    }
}
