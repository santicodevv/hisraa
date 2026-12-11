using System;
using Hisraa.SharedKernel.Results;

namespace Hisraa.Modules.Modules.Identity.Contracts;

public sealed class InstitutionStaffInvitationException : Exception
{
    public InstitutionStaffInvitationException(Error error)
        : base(error.Description)
    {
        ArgumentNullException.ThrowIfNull(error);
        Error = error;
    }

    public Error Error { get; }
}
