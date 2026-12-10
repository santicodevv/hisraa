using Knorooms.Modules.Modules.Academic.Domain;
using Knorooms.Modules.Modules.Enrollments.Domain;
using Knorooms.Modules.Modules.Students.Domain;

namespace Knorooms.UnitTests.Domain;

public sealed class DominicanEnrollmentDomainTests
{
    [Fact]
    public void StudentRecord_SupportsDominicanFieldsAndProfileUpdate()
    {
        var tenantId = Guid.CreateVersion7();
        var created = StudentRecord.Create(
            tenantId,
            "EST-2026-101",
            "María",
            "Pérez Gómez",
            new DateOnly(2014, 5, 12),
            sigerdExternalId: "RNE-123456",
            sex: BiologicalSex.Female,
            nationality: "Dominicana",
            birthPlace: "Santo Domingo",
            nationalIdNumber: null,
            birthCertificateReference: "Oficialía 1ra, Libro 10, Folio 45, Acta 2014-88",
            province: "Distrito Nacional",
            municipality: "Santo Domingo de Guzmán",
            sector: "Naco",
            streetAddress: "Calle Fantino Falco #15");

        Assert.True(created.IsSuccess);
        Assert.Equal(BiologicalSex.Female, created.Value.Sex);
        Assert.Equal("Distrito Nacional", created.Value.Province);

        var updated = created.Value.UpdateProfile(
            "María Sofía",
            "Pérez Gómez",
            new DateOnly(2014, 5, 12),
            "RNE-123456",
            BiologicalSex.Female,
            "Dominicana",
            "Santo Domingo",
            "402-1234567-8",
            "Oficialía 1ra, Libro 10, Folio 45",
            "Distrito Nacional",
            "Santo Domingo de Guzmán",
            "Piantini",
            "Av. Winston Churchill #42");

        Assert.True(updated.IsSuccess);
        Assert.Equal("María Sofía", created.Value.FirstName);
        Assert.Equal("Piantini", created.Value.Sector);
        Assert.Equal("402-1234567-8", created.Value.NationalIdNumber);
    }

    [Fact]
    public void Guardian_AllowsOptionalEmail_AndStoresNationalIdAndOccupation()
    {
        var tenantId = Guid.CreateVersion7();
        var created = Guardian.Create(
            tenantId,
            "Juana Gómez",
            email: null,
            phoneNumber: "809-555-0101",
            nationalIdNumber: "001-0123456-7",
            secondaryPhoneNumber: "829-555-0202",
            occupation: "Comerciante",
            workplace: "Mercado Modelo");

        Assert.True(created.IsSuccess);
        Assert.Null(created.Value.Email);
        Assert.Equal("001-0123456-7", created.Value.NationalIdNumber);

        var badEmail = Guardian.Create(tenantId, "Pedro", email: "correo-invalido");
        Assert.True(badEmail.IsFailure);
    }

    [Fact]
    public void GradeLevel_EnforcesModalityOnlyOnSecondarySecondCycle()
    {
        var tenantId = Guid.CreateVersion7();

        var primaryGrade = GradeLevel.Create(
            tenantId,
            EducationalStage.Primary,
            4,
            "P4",
            "4to de Primaria",
            EducationalCycle.SecondCycle,
            SecondaryModality.TechnicalProfessional);

        Assert.True(primaryGrade.IsSuccess);
        Assert.Equal(SecondaryModality.General, primaryGrade.Value.Modality);

        var secondaryTech = GradeLevel.Create(
            tenantId,
            EducationalStage.Secondary,
            5,
            "S5-TP",
            "5to de Secundaria (Técnico-Profesional)",
            EducationalCycle.SecondCycle,
            SecondaryModality.TechnicalProfessional);

        Assert.True(secondaryTech.IsSuccess);
        Assert.Equal(SecondaryModality.TechnicalProfessional, secondaryTech.Value.Modality);
    }

    [Fact]
    public void StudentEnrollment_SupportsAdmissionProfileAndStatusTransitions()
    {
        var tenantId = Guid.CreateVersion7();
        var enrollment = StudentEnrollment.Create(
            tenantId,
            Guid.CreateVersion7(),
            Guid.CreateVersion7(),
            Guid.CreateVersion7(),
            EnrollmentAdmissionType.Transfer,
            isRepeatingGrade: false,
            ScholarshipStatus.Partial,
            "Beca 50% excelencia",
            "Colegio San José",
            "MINERD-00451",
            EnrollmentStatus.PreEnrolled).Value;

        Assert.Equal(EnrollmentStatus.PreEnrolled, enrollment.Status);
        Assert.Equal(EnrollmentAdmissionType.Transfer, enrollment.AdmissionType);
        Assert.Equal(ScholarshipStatus.Partial, enrollment.ScholarshipStatus);

        Assert.True(enrollment.ChangeStatus(EnrollmentStatus.Active).IsSuccess);
        Assert.True(enrollment.ChangeStatus(EnrollmentStatus.Withdrawn, reason: null).IsFailure);
        Assert.True(enrollment.ChangeStatus(EnrollmentStatus.Withdrawn, reason: "Traslado familiar a Santiago").IsSuccess);
        Assert.Equal(EnrollmentStatus.Withdrawn, enrollment.Status);
    }

    [Fact]
    public void StudentDocuments_DefaultCatalogAndSubmissionReviewFlowWork()
    {
        var tenantId = Guid.CreateVersion7();
        var catalog = EnrollmentDocumentRequirement.CreateDefaultDominicanCatalog(tenantId);

        Assert.Equal(6, catalog.Count);
        Assert.Contains(catalog, r => r.DocumentTypeCode == "BIRTH_CERTIFICATE" && r.IsMandatory);

        var submission = StudentDocumentSubmission.CreateUploaded(
            tenantId,
            Guid.CreateVersion7(),
            enrollmentId: null,
            catalog[0].Id,
            Guid.CreateVersion7()).Value;

        Assert.Equal(DocumentSubmissionStatus.Uploaded, submission.Status);

        var reviewerId = Guid.CreateVersion7();
        Assert.True(submission.Reject(reviewerId, notes: null).IsFailure);
        Assert.True(submission.Reject(reviewerId, "Documento ilegible").IsSuccess);
        Assert.Equal(DocumentSubmissionStatus.Rejected, submission.Status);

        submission.ReplaceFile(Guid.CreateVersion7());
        Assert.Equal(DocumentSubmissionStatus.Uploaded, submission.Status);

        Assert.True(submission.Verify(reviewerId, "Acta conforme").IsSuccess);
        Assert.Equal(DocumentSubmissionStatus.Verified, submission.Status);
    }
}
