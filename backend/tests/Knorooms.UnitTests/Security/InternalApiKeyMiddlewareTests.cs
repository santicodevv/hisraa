using Knorooms.Api.Security;
using Microsoft.AspNetCore.Http;

namespace Knorooms.UnitTests.Security;

public sealed class InternalApiKeyMiddlewareTests
{
    private const string Key = "k7Jd9sLq2VmXp4TnRz8WcYbHf3GuAe6Q";

    private static async Task<(DefaultHttpContext Context, bool NextCalled)> RunAsync(
        string? configuredKey, string path, string? headerValue, bool addHeader = true)
    {
        var nextCalled = false;
        var middleware = new InternalApiKeyMiddleware(_ => { nextCalled = true; return Task.CompletedTask; }, configuredKey);
        var context = new DefaultHttpContext();
        context.Response.Body = new MemoryStream();
        context.Request.Path = path;
        if (addHeader && headerValue is not null)
            context.Request.Headers[InternalApiKeyMiddleware.HeaderName] = headerValue;

        await middleware.InvokeAsync(context);
        return (context, nextCalled);
    }

    [Fact]
    public async Task MissingHeader_Returns401ProblemWithoutCallingNext()
    {
        var (context, nextCalled) = await RunAsync(Key, "/api/students", null);

        Assert.False(nextCalled);
        Assert.Equal(StatusCodes.Status401Unauthorized, context.Response.StatusCode);
        Assert.StartsWith("application/problem+json", context.Response.ContentType);
        context.Response.Body.Position = 0;
        var body = await new StreamReader(context.Response.Body).ReadToEndAsync();
        Assert.DoesNotContain(Key, body);
    }

    [Theory]
    [InlineData("wrong-key")]
    [InlineData("k7Jd9sLq2VmXp4TnRz8WcYbHf3GuAe6R")]
    [InlineData("")]
    public async Task WrongHeader_Returns401(string value)
    {
        var (context, nextCalled) = await RunAsync(Key, "/api/students", value);

        Assert.False(nextCalled);
        Assert.Equal(StatusCodes.Status401Unauthorized, context.Response.StatusCode);
    }

    [Fact]
    public async Task DuplicatedHeader_Returns401()
    {
        var nextCalled = false;
        var middleware = new InternalApiKeyMiddleware(_ => { nextCalled = true; return Task.CompletedTask; }, Key);
        var context = new DefaultHttpContext();
        context.Response.Body = new MemoryStream();
        context.Request.Path = "/api/students";
        context.Request.Headers[InternalApiKeyMiddleware.HeaderName] = new Microsoft.Extensions.Primitives.StringValues([Key, Key]);

        await middleware.InvokeAsync(context);

        Assert.False(nextCalled);
        Assert.Equal(StatusCodes.Status401Unauthorized, context.Response.StatusCode);
    }

    [Fact]
    public async Task CorrectHeader_CallsNext()
    {
        var (context, nextCalled) = await RunAsync(Key, "/api/students", Key);

        Assert.True(nextCalled);
        Assert.Equal(StatusCodes.Status200OK, context.Response.StatusCode);
    }

    [Theory]
    [InlineData("/health/live")]
    [InlineData("/HEALTH/LIVE")]
    public async Task HealthPaths_BypassKey(string path)
    {
        var (_, nextCalled) = await RunAsync(Key, path, null);

        Assert.True(nextCalled);
    }

    [Theory]
    [InlineData("/healthcheck-admin")]
    [InlineData("/health/ready")]
    [InlineData("/health")]
    public async Task NonLivenessPaths_DoNotBypassKey(string path)
    {
        var (context, nextCalled) = await RunAsync(Key, path, null);

        Assert.False(nextCalled);
        Assert.Equal(StatusCodes.Status401Unauthorized, context.Response.StatusCode);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    public async Task NoKeyConfigured_IsNoOp(string? configured)
    {
        var (context, nextCalled) = await RunAsync(configured, "/api/students", null);

        Assert.True(nextCalled);
        Assert.Equal(StatusCodes.Status200OK, context.Response.StatusCode);
    }
}
